import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AppState, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { LinearGradient } from 'react-native-svg';
import StreakRing from '../components/StreakRing';
import { IDLE_TIMER, pause, start, type TimerState } from '../mow/mowSegments';
import type { Mow, Position, Property } from '../mow/models';
import type { RootStackParamList, RootTabParamList } from '../mow/navigation';
import { colors } from '../theme';
import HomeScreen from './HomeScreen';

// Home reads mows + the default property through the repositories; mock them.
jest.mock('../mow/asyncStorageRepositories', () => ({
  mowRepository: { listMows: jest.fn() },
  propertyRepository: { getOrCreateDefault: jest.fn() },
}));
// The launch-time unfinished-mow recovery hook is covered by its own test; stub
// it here so Home's tests stay focused on the dashboard and touch no storage.
// Grass growth reads a cache and the weather; its own tests cover that. Home
// tests drive the weather state directly (loading unless a test says otherwise).
let mockGrowthWeather: unknown = { phase: 'loading' };
const mockGrowthRetry = jest.fn();
const mockGrowthActive: boolean[] = [];
jest.mock('../growth/useGrassGrowth', () => ({
  useGrassGrowth: (active: boolean) => {
    mockGrowthActive.push(active);
    return { weather: mockGrowthWeather, retry: mockGrowthRetry };
  },
}));
jest.mock('../mow/unfinishedMowRecovery', () => ({
  useUnfinishedMowRecovery: jest.fn(),
}));
// Home reads the in-progress timer from the same shared store as the banner.
jest.mock('../mow/useInProgressTimer', () => ({
  useInProgressTimer: jest.fn(),
}));
// The share preview is covered by its own tests; a marker keeps this one free
// of view-shot and the native share sheet.
jest.mock('../share/ShareCardModal', () => {
  const { Text: MockText } = require('react-native');
  return {
    __esModule: true,
    default: ({ model }: { model: { heroValue: string } }) => (
      <MockText>{`SHARE_MODAL ${model.heroValue}`}</MockText>
    ),
  };
});
// The local-notification boundary and the asked-year flag: no native module,
// no storage.
jest.mock('../reminder/ExpoReminderService', () => ({
  expoReminderService: {
    getPermission: jest.fn(),
    requestPermission: jest.fn(),
    schedule: jest.fn(),
    cancel: jest.fn(),
    scheduleReport: jest.fn(),
    cancelReport: jest.fn(),
    onTap: jest.fn(),
  },
}));
jest.mock('../reminder/askedStore', () => ({
  readAskedYear: jest.fn(),
  writeAskedYear: jest.fn(),
}));
jest.mock('../report/dismissedStore', () => ({
  readDismissedMonth: jest.fn(),
  writeDismissedMonth: jest.fn(),
}));
import {
  mowRepository,
  propertyRepository,
} from '../mow/asyncStorageRepositories';
import { expoReminderService } from '../reminder/ExpoReminderService';
import { readAskedYear, writeAskedYear } from '../reminder/askedStore';
import { readDismissedMonth, writeDismissedMonth } from '../report/dismissedStore';
import { useInProgressTimer } from '../mow/useInProgressTimer';
import { useUnfinishedMowRecovery } from '../mow/unfinishedMowRecovery';

const listMows = mowRepository.listMows as jest.Mock;
const getProperty = propertyRepository.getOrCreateDefault as jest.Mock;
const useTimer = useInProgressTimer as jest.Mock;

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

// Mirror the real shell: a root stack whose first screen is the tab navigator,
// with marker screens for every route Home can navigate to.
const Tab = createBottomTabNavigator<RootTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

function Tabs() {
  return (
    // No tab bar: the real one is covered by RootTabs.test, and the default one
    // would add its own text nodes to the tree.
    <Tab.Navigator tabBar={() => null} screenOptions={{ headerShown: false }}>
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Mow">{() => <Text>MOW_TAB_SCREEN</Text>}</Tab.Screen>
      <Tab.Screen name="Profile">
        {({ route }) => <Text>{`PROFILE openLocation=${String(route.params?.openLocation)}`}</Text>}
      </Tab.Screen>
    </Tab.Navigator>
  );
}

async function renderHome(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <NavigationContainer>
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Tabs" component={Tabs} />
            <Stack.Screen name="YardReport">{() => <Text>YARD_REPORT_SCREEN</Text>}</Stack.Screen>
            <Stack.Screen name="Statistics">{() => <Text>STATISTICS</Text>}</Stack.Screen>
            <Stack.Screen name="MowDetail">
              {({ route }) => <Text>{`MOW_DETAIL ${route.params.mowId}`}</Text>}
            </Stack.Screen>
            <Stack.Screen name="SaveMow">
              {({ route }) => (
                <Text>{`SAVE_MOW manual=${String(route.params.manual)} start=${route.params.draft.startedAt} dur=${route.params.draft.durationSeconds}`}</Text>
              )}
            </Stack.Screen>
            <Stack.Screen name="LawnDraw">
              {({ route }) => (
                <Text>{`LAWN_DRAW ${route.params.propertyId} ${route.params.mode}`}</Text>
              )}
            </Stack.Screen>
          </Stack.Navigator>
        </NavigationContainer>
      </SafeAreaProvider>,
    );
  });
  await act(async () => {}); // flush the repository reads
  return tree;
}

const text = (t: ReactTestRenderer) => JSON.stringify(t.toJSON());
function buttons(t: ReactTestRenderer): string[] {
  return ['Start mow', 'Share last mow', 'Log a past mow'].filter((label) => text(t).includes(`"${label}"`));
}
async function pressText(t: ReactTestRenderer, label: string): Promise<void> {
  // The nearest ancestor with an onPress (the Pressable wrapping the label).
  let node = t.root.findAll(
    (n) => (n.type as unknown) === 'Text' && n.props.children === label,
  )[0].parent;
  while (node && typeof node.props.onPress !== 'function') node = node.parent;
  await act(async () => {
    node!.props.onPress();
  });
}
const ring = (t: ReactTestRenderer) => t.root.findByType(StreakRing).props;
/** Style of the Text node that renders `label`. */
function textStyle(t: ReactTestRenderer, label: string) {
  return StyleSheet.flatten(
    t.root.findAll((n) => (n.type as unknown) === 'Text' && n.props.children === label)[0].props
      .style,
  );
}

// Wednesday 2026-12-02 12:00 UTC. Its ISO week runs Mon Nov 30 - Sun Dec 6.
const NOW = Date.UTC(2026, 11, 2, 12, 0, 0);
const DAY = 86_400_000;
const THIS_WEEK = NOW - 1 * DAY; // Tue Dec 1
const LAST_WEEK = NOW - 6 * DAY; // Thu Nov 26
const TWO_WEEKS_AGO = NOW - 13 * DAY; // Thu Nov 19
const LONG_AGO = NOW - 40 * DAY;

const PROPERTY: Property = {
  id: 'p1',
  name: 'My Lawn',
  createdAt: 0,
  zones: [
    { id: 'front', name: 'Front', vertices: [], areaSqFt: 6200 },
    { id: 'back', name: 'Back', vertices: [], areaSqFt: 3800 },
  ],
};
const NO_LAWN: Property = { ...PROPERTY, zones: [] };

function makeMow(overrides: Partial<Mow>): Mow {
  const startedAt = overrides.startedAt ?? THIS_WEEK;
  return {
    id: 'm1',
    propertyId: 'p1',
    startedAt,
    endedAt: startedAt + 2538_000,
    durationSeconds: 2538, // 42:18
    ...overrides,
  };
}
function setTimer(state: TimerState): void {
  useTimer.mockReturnValue({ loaded: true, state });
}

beforeEach(() => {
  mockGrowthWeather = { phase: 'loading' };
  mockGrowthActive.length = 0;
  jest.spyOn(Date, 'now').mockImplementation(() => NOW);
  setTimer(IDLE_TIMER);
  getProperty.mockResolvedValue(PROPERTY);
  (expoReminderService.getPermission as jest.Mock).mockResolvedValue('undetermined');
  (expoReminderService.schedule as jest.Mock).mockResolvedValue(undefined);
  (expoReminderService.cancel as jest.Mock).mockResolvedValue(undefined);
  (readAskedYear as jest.Mock).mockResolvedValue(null);
  (writeAskedYear as jest.Mock).mockResolvedValue(undefined);
  (expoReminderService.scheduleReport as jest.Mock).mockResolvedValue(undefined);
  (expoReminderService.cancelReport as jest.Mock).mockResolvedValue(undefined);
  (readDismissedMonth as jest.Mock).mockResolvedValue(null);
  (writeDismissedMonth as jest.Mock).mockResolvedValue(undefined);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

describe('HomeScreen - Session hero (D-131)', () => {
  const heroLabel = (t: ReactTestRenderer) =>
    t.root.findByProps({ accessibilityHint: 'Opens mow detail', accessibilityRole: 'button' }).props
      .accessibilityLabel;

  it('shows the label, the duration, the stats THAT mow has, and the ring', async () => {
    // The newest mow covered only the Front zone (6,200 of 10,000 sq ft).
    listMows.mockResolvedValue([
      makeMow({ zoneIds: ['front'], hocInches: 3, clippingBags: 2, activity: { steps: 4120, distanceMi: 1.8, capturedAt: '2026-12-01T12:00:00Z' } }),
    ]);
    const t = await renderHome();
    expect(text(t)).toContain('Mowed yesterday'); // Tue Dec 1, the day before NOW
    expect(text(t)).toContain('42:18');
    expect(text(t)).not.toContain('00:42:18');
    for (const s of ['"6,200"', '"sq ft"', '"3\\""', '"height"', '"2"', '"bags"']) {
      expect(text(t)).toContain(s);
    }
    expect(text(t)).not.toContain('"steps"'); // three at most
    expect(text(t)).toContain('week streak');
    expect(ring(t)).toMatchObject({ size: 82, band: 8 });
  });

  it('VoiceOver reads the hero as one element; the action is the hint, the button its own', async () => {
    listMows.mockResolvedValue([
      makeMow({ id: 'a', zoneIds: ['front'] }),
      makeMow({ id: 'b', startedAt: LAST_WEEK }),
    ]);
    const t = await renderHome();
    expect(heroLabel(t)).toBe('Mowed yesterday. 42:18. 6,200 sq ft. 2 week streak');
    expect(buttons(t)).toEqual(['Share last mow', 'Log a past mow']);
  });

  it('labels by day: a weekday within 6 days, else Last mow and the date', async () => {
    // In season, so no Season hero takes the top.
    const OCT = new Date(2026, 9, 14, 12).getTime(); // Wednesday
    jest.spyOn(Date, 'now').mockImplementation(() => OCT);
    listMows.mockResolvedValue([makeMow({ startedAt: new Date(2026, 9, 8, 9).getTime() })]); // Thu
    expect(text(await renderHome())).toContain('Mowed Thu');
    getProperty.mockResolvedValue(NO_LAWN);
    listMows.mockResolvedValue([makeMow({ startedAt: new Date(2026, 8, 1, 9).getTime() })]);
    const t = await renderHome();
    expect(heroLabel(t)).toBe('Last mow - Sep 1. 42:18. Start a new streak. 0 week streak');
  });

  it('a leaf cleanup as the newest session: named in the hero, ring full, its own share button', async () => {
    listMows.mockResolvedValue([
      makeMow({ id: 'leaf', job: 'leaf_cleanup', zoneIds: ['front'] }),
      makeMow({ id: 'b', startedAt: LAST_WEEK }),
    ]);
    const t = await renderHome();
    expect(text(t)).toContain('Leaves cleared yesterday');
    expect(ring(t)).toMatchObject({ value: 2, full: true }); // it kept the streak
    expect(text(t)).toContain('"Share leaf cleanup"');
  });

  it('a pre-emergent as the newest session: named in the hero and the share button', async () => {
    listMows.mockResolvedValue([
      makeMow({ id: 'pre', job: 'pre_emergent', startedAt: THIS_WEEK }),
      makeMow({ id: 'm', startedAt: LAST_WEEK }),
    ]);
    const t = await renderHome();
    expect(text(t)).toContain('Pre-emergent down yesterday');
    expect(text(t)).toContain('Share pre-emergent');
    expect(ring(t)).toMatchObject({ full: true });
  });

  it('the After photo is the picture (452 tall); none is plain (200 tall)', async () => {
    listMows.mockResolvedValue([makeMow({ afterPhotoUri: 'file:///after.jpg' })]);
    let t = await renderHome();
    expect(t.root.findByProps({ testID: 'hero-photo' }).props.source).toEqual({ uri: 'file:///after.jpg' });
    listMows.mockResolvedValue([makeMow({})]);
    t = await renderHome();
    expect(t.root.findAllByProps({ testID: 'hero-photo' })).toHaveLength(0);
    expect(text(t)).toContain('home-wordmark');
  });

  it('a photo that fails to load falls back to plain, never an error', async () => {
    listMows.mockResolvedValue([makeMow({ afterPhotoUri: 'file:///gone.jpg' })]);
    const t = await renderHome();
    await act(async () => t.root.findByProps({ testID: 'hero-photo' }).props.onError());
    expect(t.root.findAllByProps({ testID: 'hero-photo' })).toHaveLength(0);
    expect(text(t)).toContain('42:18');
  });

  it('the status bar is light over the picture and dark once it scrolls past, even after a photo fails', async () => {
    listMows.mockResolvedValue([makeMow({ afterPhotoUri: 'file:///after.jpg' })]);
    const t = await renderHome();
    const style = () => t.root.findByType(StatusBar).props.style;
    const scrollTo = async (y: number) =>
      act(async () =>
        t.root
          .findAll((n) => typeof n.type === 'string' && typeof n.props.onScroll === 'function')[0]
          .props.onScroll({ nativeEvent: { contentOffset: { x: 0, y } } }),
      );
    const layout = async (height: number) =>
      act(async () =>
        t.root
          .findAll((n) => typeof n.type === 'string' && n.props.testID === 'session-hero-picture')[0]
          .props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height } } }),
      );
    await layout(452);
    expect(style()).toBe('light');
    await scrollTo(300);
    expect(style()).toBe('light'); // 452 - 47 inset = 405
    await scrollTo(410);
    expect(style()).toBe('dark');
    // The photo fails: the plain band is 200 tall, so 300 is already past it.
    await act(async () => t.root.findByProps({ testID: 'hero-photo' }).props.onError());
    await layout(200);
    await scrollTo(300);
    expect(style()).toBe('dark');
    await scrollTo(100);
    expect(style()).toBe('light');
  });

  it('pads the scroll content by 110, plus the banner (62) while a mow is in progress', async () => {
    const padding = (t: ReactTestRenderer) =>
      StyleSheet.flatten(
        t.root.findAll(
          (n) => typeof n.type === 'string' && n.props.contentContainerStyle !== undefined,
        )[0].props.contentContainerStyle,
      ).paddingBottom;
    listMows.mockResolvedValue([makeMow({})]);
    expect(padding(await renderHome())).toBe(110); // bottom inset (34) is NOT added
    setTimer(start(NOW - 60_000));
    expect(padding(await renderHome())).toBe(172);
  });

  it('a whole-lawn mow (no zone selection) shows the whole lawn area', async () => {
    listMows.mockResolvedValue([makeMow({})]);
    expect(text(await renderHome())).toContain('"10,000"');
  });

  it('reads H:MM:SS for a mow of an hour or more', async () => {
    listMows.mockResolvedValue([makeMow({ durationSeconds: 3738 })]);
    expect(text(await renderHome())).toContain('1:02:18');
  });

  it('the hero opens Mow detail for the NEWEST mow', async () => {
    listMows.mockResolvedValue([
      makeMow({ id: 'newest' }),
      makeMow({ id: 'older', startedAt: LAST_WEEK }),
    ]);
    const t = await renderHome();
    await pressText(t, 'Mowed yesterday');
    expect(text(t)).toContain('MOW_DETAIL newest');
  });
});

describe('HomeScreen - state table', () => {
  it('mowed this week: full ring, no status line, Share last mow', async () => {
    listMows.mockResolvedValue([
      makeMow({ id: 'a' }),
      makeMow({ id: 'b', startedAt: LAST_WEEK }),
    ]);
    const t = await renderHome();
    expect(ring(t)).toMatchObject({ value: 2, full: true });
    expect(t.root.findAllByType(LinearGradient).length).toBeGreaterThan(0); // gradient ring
    for (const line of ['Mowing now', 'Mow to keep your streak', 'Start a new streak', 'Streak on hold for winter']) {
      expect(text(t)).not.toContain(line);
    }
    expect(buttons(t)).toEqual(['Share last mow', 'Log a past mow']);
  });

  it('Share last mow opens the share preview for the newest mow', async () => {
    listMows.mockResolvedValue([
      makeMow({ id: 'a', durationSeconds: 1805 }),
      makeMow({ id: 'b', startedAt: LAST_WEEK, durationSeconds: 999 }),
    ]);
    const t = await renderHome();
    expect(text(t)).not.toContain('SHARE_MODAL');
    await pressText(t, 'Share last mow');
    expect(text(t)).toContain('SHARE_MODAL 30:05');
  });

  it('streak at risk: empty ring with the streak number, the status line, Start mow', async () => {
    // In season: a December week is dormant (D-110) and reads "on hold" instead.
    const OCT = new Date(2026, 9, 14, 12).getTime(); // Wednesday
    jest.spyOn(Date, 'now').mockImplementation(() => OCT);
    listMows.mockResolvedValue([
      makeMow({ id: 'a', startedAt: OCT - 6 * DAY }),
      makeMow({ id: 'b', startedAt: OCT - 13 * DAY }),
    ]);
    const t = await renderHome();
    expect(ring(t)).toMatchObject({ value: 2, full: false });
    expect(text(t)).toContain('Mow to keep your streak');
    expect(textStyle(t, 'Mow to keep your streak').color).toBe(colors.textSecondary);
    expect(buttons(t)).toEqual(['Start mow', 'Log a past mow']);
  });

  it('dormant season: a live streak with nothing this week is on hold, not at risk', async () => {
    // February with no mow last year: no Season Recap, so the Session hero stays.
    const FEB = new Date(2027, 1, 17, 12).getTime(); // Wednesday
    jest.spyOn(Date, 'now').mockImplementation(() => FEB);
    listMows.mockResolvedValue([
      makeMow({ id: 'a', startedAt: FEB - 7 * DAY }),
      makeMow({ id: 'b', startedAt: FEB - 14 * DAY }),
    ]);
    const t = await renderHome();
    expect(ring(t)).toMatchObject({ value: 2, full: false });
    expect(text(t)).toContain('Streak on hold for winter');
    expect(text(t)).not.toContain('Mow to keep your streak');
  });

  it('streak lapsed: empty ring reading 0, Start a new streak, Start mow', async () => {
    const OCT = new Date(2026, 9, 14, 12).getTime();
    jest.spyOn(Date, 'now').mockImplementation(() => OCT);
    listMows.mockResolvedValue([makeMow({ startedAt: OCT - 40 * DAY })]);
    const t = await renderHome();
    expect(ring(t)).toMatchObject({ value: 0, full: false });
    expect(text(t)).toContain('Start a new streak');
    expect(buttons(t)).toEqual(['Start mow', 'Log a past mow']);
  });

  it('Start mow switches to the Mow tab', async () => {
    listMows.mockResolvedValue([makeMow({ startedAt: LONG_AGO })]);
    const t = await renderHome();
    expect(text(t)).not.toContain('MOW_TAB_SCREEN');
    await pressText(t, 'Start mow');
    expect(text(t)).toContain('MOW_TAB_SCREEN');
  });

  it.each([
    ['running', start(NOW - 60_000)],
    ['paused', pause(start(NOW - 60_000), NOW - 30_000)],
  ])('mow in progress (%s): Mowing now, empty ring, NO buttons', async (_n, state) => {
    setTimer(state);
    // Even with a mow already logged this week, the in-progress state wins.
    listMows.mockResolvedValue([makeMow({})]);
    const t = await renderHome();
    expect(text(t)).toContain('Mowing now');
    expect(ring(t)).toMatchObject({ value: 1, full: false });
    expect(buttons(t)).toEqual([]);
  });

  it('a timer that has not finished loading is not treated as a mow in progress', async () => {
    useTimer.mockReturnValue({ loaded: false, state: IDLE_TIMER });
    listMows.mockResolvedValue([makeMow({ startedAt: LONG_AGO })]);
    expect(buttons(await renderHome())).toEqual(['Start mow', 'Log a past mow']);
  });

  it('no lawn drawn: no sq ft stat, and an unlock link takes the old ALL TIME slot', async () => {
    getProperty.mockResolvedValue(NO_LAWN);
    listMows.mockResolvedValue([makeMow({})]);
    const t = await renderHome();
    expect(text(t)).not.toContain('"sq ft"');
    expect(text(t)).not.toContain('"null"'); // never a bare null
    expect(text(t)).not.toContain('"--"'); // never a dash
    expect(textStyle(t, 'Draw your lawn to unlock sq ft').color).toBe(colors.primary);
    expect(buttons(t)).toEqual(['Share last mow', 'Log a past mow']);
    await pressText(t, 'Draw your lawn to unlock sq ft');
    expect(text(t)).toContain('LAWN_DRAW p1 create');
  });

  it('with a lawn drawn there is no placeholder and no unlock link', async () => {
    listMows.mockResolvedValue([makeMow({})]);
    const t = await renderHome();
    expect(text(t)).not.toContain('"--"');
    expect(text(t)).not.toContain('Draw your lawn to unlock sq ft');
  });

  it('empty with no lawn: the plain Lawn hero, 0 mows, Draw your lawn, Start mow', async () => {
    getProperty.mockResolvedValue(NO_LAWN);
    listMows.mockResolvedValue([]);
    const t = await renderHome();
    expect(text(t)).toContain('Your season');
    expect(text(t)).toContain('0 mows');
    expect(text(t)).toContain('Log your first mow to start your season.');
    expect(
      t.root.findAll(
        (n) =>
          typeof n.type === 'string' &&
          n.props.accessible === true &&
          n.props.accessibilityLabel === 'Your season. 0 mows. Log your first mow to start your season.',
      ),
    ).toHaveLength(1);
    expect(buttons(t)).toEqual(['Start mow', 'Log a past mow']);
    expect(text(t)).not.toContain('ALL TIME');
    expect(t.root.findAllByType(StreakRing)).toHaveLength(0);
    await pressText(t, 'Draw your lawn');
    expect(text(t)).toContain('LAWN_DRAW p1 create');
  });

  it('empty with a lawn: Your lawn and its size over the lawn picture', async () => {
    listMows.mockResolvedValue([]);
    const t = await renderHome();
    expect(text(t)).toContain('Your lawn');
    expect(text(t)).toContain('10,000 sq ft');
    expect(t.root.findAllByProps({ testID: 'hero-lawn-art' }).length).toBeGreaterThan(0);
    expect(text(t)).not.toContain('Draw your lawn');
    await pressText(t, 'Start mow');
    expect(text(t)).toContain('MOW_TAB_SCREEN');
  });

  it('empty with the first mow in progress: no Start mow (the banner carries Finish)', async () => {
    setTimer(start(NOW - 60_000));
    listMows.mockResolvedValue([]);
    const t = await renderHome();
    expect(text(t)).toContain('Your lawn');
    expect(buttons(t)).toEqual([]);
  });

  it('Log a past mow opens Save mow for hand entry, starting an hour ago on a 5-minute mark', async () => {
    jest.spyOn(Date, 'now').mockImplementation(() => NOW + 7 * 60_000 + 13_000); // 12:07:13
    listMows.mockResolvedValue([makeMow({ startedAt: LONG_AGO })]);
    const t = await renderHome();
    await pressText(t, 'Log a past mow');
    expect(text(t)).toContain(`SAVE_MOW manual=true start=${NOW - 55 * 60_000} dur=0`);
  });

  it('Log a past mow is offered on the empty state too, and opens hand entry', async () => {
    listMows.mockResolvedValue([]);
    const t = await renderHome();
    await pressText(t, 'Log a past mow');
    expect(text(t)).toContain('SAVE_MOW manual=true');
  });

  it('sits under the filled action as a text button (one primary on the screen)', async () => {
    listMows.mockResolvedValue([makeMow({})]);
    const t = await renderHome();
    const variants = t.root
      .findAll((n) => typeof n.props.label === 'string' && typeof n.props.variant === 'string')
      .map((n) => [n.props.label, n.props.variant]);
    expect(variants).toEqual([
      ['Share last mow', 'primary'],
      ['Log a past mow', 'text'],
    ]);
  });

  it('an unfinished mow recovered at launch opens Save mow for hand entry', async () => {
    listMows.mockResolvedValue([makeMow({ startedAt: LONG_AGO })]);
    const t = await renderHome();
    const openSaveMow = (useUnfinishedMowRecovery as jest.Mock).mock.calls[0][0];
    await act(async () => {
      openSaveMow({ startedAt: LAST_WEEK, endedAt: LAST_WEEK, durationSeconds: 0 });
    });
    expect(text(t)).toContain(`SAVE_MOW manual=true start=${LAST_WEEK} dur=0`);
  });

  it('renders the error state (not an eternal blank) when a read rejects', async () => {
    listMows.mockRejectedValue(new Error('read failed'));
    const t = await renderHome();
    expect(text(t)).toContain("Couldn't load");
    expect(text(t)).toContain('Retry');
    expect(text(t)).not.toContain('LAST MOW');
    expect(text(t)).not.toContain('NO MOWS YET');
  });
});

describe('HomeScreen - ALL TIME', () => {
  it('has left Home (D-131): Statistics shows the same under LIFETIME', async () => {
    listMows.mockResolvedValue([makeMow({ id: 'a' }), makeMow({ id: 'b', startedAt: LAST_WEEK })]);
    const t = await renderHome();
    expect(text(t)).not.toContain('ALL TIME');
    expect(t.root.findAll((n) => n.props.testID === 'stat-row-divider')).toHaveLength(0);
  });

  it('all user-facing copy on Home is ASCII', async () => {
    for (const property of [PROPERTY, NO_LAWN]) {
      getProperty.mockResolvedValue(property);
      for (const mows of [[], [makeMow({})], [makeMow({ startedAt: LONG_AGO })]]) {
        listMows.mockResolvedValue(mows);
        const strings: string[] = [];
        (await renderHome()).root
          .findAll((n) => (n.type as unknown) === 'Text')
          .forEach((n) => {
            const c = n.props.children;
            if (typeof c === 'string' || typeof c === 'number') strings.push(String(c));
          });
        expect(strings.length).toBeGreaterThan(0);
        // eslint-disable-next-line no-control-regex
        for (const s of strings) expect(s).toMatch(/^[\x00-\x7F]*$/);
      }
    }
  });
});

describe('HomeScreen - the hero map (D-131, part 3)', () => {
  const RING = (lng: number): Position[] => [
    [lng, 32.9],
    [lng + 0.001, 32.9],
    [lng + 0.001, 32.901],
  ];
  const MAPPED: Property = {
    ...PROPERTY,
    zones: [
      { id: 'front', name: 'Front', vertices: RING(-97.1), areaSqFt: 6200 },
      { id: 'back', name: 'Back', vertices: RING(-97.2), areaSqFt: 3800 },
    ],
  };
  const saved = process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN;
  beforeEach(() => {
    process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN = 'pk.test';
    getProperty.mockResolvedValue(MAPPED);
  });
  afterEach(() => {
    process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN = saved;
  });
  const host = (t: ReactTestRenderer, type: string) =>
    t.root.findAll((n) => n.type === type);
  const pictureHeight = (t: ReactTestRenderer, id: string) => {
    const node = t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id)[0];
    return StyleSheet.flatten(node.props.style).height;
  };

  it('Session hero with no photo: the map of the covered zones, 452 tall, art until it loads', async () => {
    listMows.mockResolvedValue([makeMow({ startedAt: THIS_WEEK, zoneIds: ['front'] })]);
    const t = await renderHome();
    expect(host(t, 'MapView')).toHaveLength(1);
    expect(pictureHeight(t, 'session-hero-picture')).toBe(452);
    const source = host(t, 'ShapeSource')[0];
    expect(source.props.id).toBe('hero-zones');
    expect(source.props.shape.features.map((f: { id: string }) => f.id)).toEqual(['front']);
    // Every gesture off; the logo and attribution stay on, under the wordmark.
    const map = host(t, 'MapView')[0].props;
    expect(map).toMatchObject({
      scrollEnabled: false,
      zoomEnabled: false,
      pitchEnabled: false,
      rotateEnabled: false,
      logoEnabled: true,
      attributionEnabled: true,
    });
    expect(map.logoPosition.top).toBe(map.attributionPosition.top);
    // Loading: the lawn art stands in.
    expect(t.root.findAllByProps({ testID: 'hero-lawn-art' }).length).toBeGreaterThan(0);
    await act(async () => map.onDidFinishLoadingMap());
    expect(t.root.findAllByProps({ testID: 'hero-lawn-art' })).toHaveLength(0);
    // The scrim over the map never takes the logo's and (i)'s taps.
    const scrimWrap = t.root.findAll(
      (n) => typeof n.type === 'string' && n.props.pointerEvents === 'none' &&
        n.findAll((c) => c.props.id === 'heroScrim').length > 0,
    );
    expect(scrimWrap.length).toBeGreaterThan(0);
    // Below the ornament row, a plain view takes taps for the hero.
    const catcher = t.root.findAll(
      (n) => typeof n.type === 'string' && n.props.testID === 'hero-map-tap-catcher',
    )[0];
    expect(StyleSheet.flatten(catcher.props.style).top).toBeGreaterThan(map.logoPosition.top);
    // A tile error after the first load leaves the map up.
    await act(async () => host(t, 'MapView')[0].props.onMapLoadingError());
    expect(host(t, 'MapView')).toHaveLength(1);
  });

  it('a failed map is tried again when the app comes back to the foreground', async () => {
    const listeners: ((s: string) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, fn) => {
      listeners.push(fn as (s: string) => void);
      return { remove: jest.fn() } as never;
    });
    listMows.mockResolvedValue([makeMow({ startedAt: THIS_WEEK })]);
    const t = await renderHome();
    await act(async () => host(t, 'MapView')[0].props.onMapLoadingError());
    expect(host(t, 'MapView')).toHaveLength(0);
    await act(async () => listeners.forEach((fn) => fn('active')));
    expect(host(t, 'MapView')).toHaveLength(1);
  });

  it('the map shape keeps its reference across a re-render, and its source id never changes', async () => {
    listMows.mockResolvedValue([makeMow({ startedAt: THIS_WEEK, zoneIds: ['front'] })]);
    const t = await renderHome();
    const before = host(t, 'ShapeSource')[0].props.shape;
    await act(async () => host(t, 'MapView')[0].props.onDidFinishLoadingMap());
    const after = host(t, 'ShapeSource')[0];
    expect(after.props.shape).toBe(before);
    expect(after.props.id).toBe('hero-zones');
  });

  it('camera padding keeps the text clear: Session 24 at the bottom, Lawn the reserve plus 24', async () => {
    listMows.mockResolvedValue([makeMow({ startedAt: THIS_WEEK })]);
    let t = await renderHome();
    expect(host(t, 'Camera')[0].props.bounds.paddingBottom).toBe(24);
    listMows.mockResolvedValue([]);
    t = await renderHome();
    expect(host(t, 'Camera')[0].props.bounds.paddingBottom).toBe(224);
  });

  it('a photo that fails with a lawn drawn: the map takes its place at 452', async () => {
    listMows.mockResolvedValue([
      makeMow({ startedAt: THIS_WEEK, afterPhotoUri: 'file:///after.jpg' }),
    ]);
    const t = await renderHome();
    expect(host(t, 'MapView')).toHaveLength(0);
    await act(async () => t.root.findByProps({ testID: 'hero-photo' }).props.onError());
    expect(host(t, 'MapView')).toHaveLength(1);
    expect(pictureHeight(t, 'session-hero-picture')).toBe(452);
  });

  it('a map that fails stays plain with the art, at the same height, never an error', async () => {
    listMows.mockResolvedValue([makeMow({ startedAt: THIS_WEEK })]);
    const t = await renderHome();
    await act(async () => host(t, 'MapView')[0].props.onMapLoadingError());
    expect(host(t, 'MapView')).toHaveLength(0);
    expect(t.root.findAllByProps({ testID: 'hero-lawn-art' }).length).toBeGreaterThan(0);
    expect(pictureHeight(t, 'session-hero-picture')).toBe(452);
    expect(text(t)).not.toContain('Something went wrong');
  });

  it('a photo wins over the map', async () => {
    listMows.mockResolvedValue([
      makeMow({ startedAt: THIS_WEEK, afterPhotoUri: 'file:///after.jpg' }),
    ]);
    const t = await renderHome();
    expect(host(t, 'MapView')).toHaveLength(0);
  });

  it('no token, or no drawable zone: plain at 200, no map', async () => {
    listMows.mockResolvedValue([makeMow({ startedAt: THIS_WEEK })]);
    process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN = '';
    let t = await renderHome();
    expect(host(t, 'MapView')).toHaveLength(0);
    expect(pictureHeight(t, 'session-hero-picture')).toBe(200);
    process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN = 'pk.test';
    getProperty.mockResolvedValue(PROPERTY); // zones with no vertices
    t = await renderHome();
    expect(host(t, 'MapView')).toHaveLength(0);
  });

  it('the Lawn hero and the Season hero show the whole lawn', async () => {
    listMows.mockResolvedValue([]);
    let t = await renderHome();
    expect(host(t, 'ShapeSource')[0].props.shape.features).toHaveLength(2);
    listMows.mockResolvedValue([makeMow({ startedAt: LAST_WEEK, zoneIds: ['front'] })]);
    t = await renderHome();
    expect(t.root.findAllByProps({ testID: 'season-hero' }).length).toBeGreaterThan(0);
    expect(host(t, 'MapView')).toHaveLength(1);
    expect(host(t, 'ShapeSource')[0].props.shape.features).toHaveLength(2);
  });
});

describe('HomeScreen - Season hero (D-131, replaces the recap row)', () => {
  const seasonHero = (t: ReactTestRenderer) => t.root.findAllByProps({ testID: 'season-hero' });

  it('in December with no session this week: the season, its stats, See your season', async () => {
    listMows.mockResolvedValue([
      makeMow({ id: 'a', startedAt: LAST_WEEK, zoneIds: ['front'] }),
      makeMow({ id: 'b', startedAt: TWO_WEEKS_AGO, durationSeconds: 3600 }),
    ]);
    const t = await renderHome();
    expect(seasonHero(t).length).toBeGreaterThan(0);
    expect(t.root.findAllByProps({ testID: 'session-hero' })).toHaveLength(0);
    expect(text(t)).toContain('Your 2026 season');
    expect(text(t)).toContain('2 mows');
    expect(text(t)).toContain('"hours"');
    expect(text(t)).toContain('"16,200"'); // 6,200 + 10,000
    expect(text(t)).toContain('"week streak"');
    // One element for the facts; the button is its own.
    expect(
      t.root.findAll(
        (n) =>
          typeof n.type === 'string' &&
          n.props.accessible === true &&
          typeof n.props.accessibilityLabel === 'string' &&
          n.props.accessibilityLabel.startsWith('Your 2026 season. 2 mows. '),
      ),
    ).toHaveLength(1);
    // Under it: Start mow and the hand entry, then the Last session card.
    expect(buttons(t)).toEqual(['Start mow', 'Log a past mow']);
    expect(text(t)).toContain('Last mow');
    expect(text(t)).toContain(`Nov ${new Date(LAST_WEEK).getDate()} - 6,200 sq ft`);
    await pressText(t, 'See your season');
    expect(text(t)).toContain('SHARE_MODAL 2');
  });

  it('the newest After photo of a mow in the recap year is the picture', async () => {
    listMows.mockResolvedValue([
      makeMow({ id: 'leaf', job: 'leaf_cleanup', startedAt: LAST_WEEK, afterPhotoUri: 'file:///leaves.jpg' }),
      makeMow({ id: 'a', startedAt: TWO_WEEKS_AGO, afterPhotoUri: 'file:///mow.jpg' }),
      makeMow({ id: 'b', startedAt: LONG_AGO, afterPhotoUri: 'file:///older.jpg' }),
    ]);
    const t = await renderHome();
    expect(t.root.findByProps({ testID: 'hero-photo' }).props.source).toEqual({ uri: 'file:///mow.jpg' });
  });

  it('a leaf cleanup as the newest session: the card names it, the photo still comes from a mow', async () => {
    listMows.mockResolvedValue([
      makeMow({ id: 'leaf', job: 'leaf_cleanup', startedAt: LAST_WEEK, afterPhotoUri: 'file:///leaves.jpg' }),
      makeMow({ id: 'a', startedAt: TWO_WEEKS_AGO, afterPhotoUri: 'file:///mow.jpg' }),
    ]);
    const t = await renderHome();
    expect(text(t)).toContain('Last leaf cleanup');
    expect(t.root.findByProps({ testID: 'hero-photo' }).props.source).toEqual({ uri: 'file:///mow.jpg' });
  });

  it('no lawn drawn: no sq ft stat, the card shows the date alone and no art; 1 mow', async () => {
    getProperty.mockResolvedValue(NO_LAWN);
    listMows.mockResolvedValue([makeMow({ id: 'a', startedAt: LAST_WEEK })]);
    const t = await renderHome();
    expect(text(t)).toContain('1 mow');
    expect(text(t)).not.toContain('"sq ft"');
    expect(text(t)).toContain(`"Nov ${new Date(LAST_WEEK).getDate()}"`);
    expect(t.root.findAllByProps({ testID: 'last-session-art' })).toHaveLength(0);
  });

  it('the card art draws only the zones the session covered', async () => {
    listMows.mockResolvedValue([makeMow({ id: 'a', startedAt: LAST_WEEK, zoneIds: ['front'] })]);
    const t = await renderHome();
    const art = t.root.findByProps({ testID: 'last-session-art' });
    const zones = art.findAll((n) => Array.isArray(n.props.zones))[0].props.zones;
    expect(zones.map((z: { id: string }) => z.id)).toEqual(['front']);
  });

  it('the Last session card opens Mow detail for the newest session', async () => {
    listMows.mockResolvedValue([makeMow({ id: 'newest', startedAt: LAST_WEEK })]);
    const t = await renderHome();
    await act(async () => t.root.findByProps({ testID: 'last-session-card' }).props.onPress());
    expect(text(t)).toContain('MOW_DETAIL newest');
  });

  it('a session this week keeps the Session hero (no Season hero, no Last session card)', async () => {
    listMows.mockResolvedValue([makeMow({ startedAt: THIS_WEEK }), makeMow({ id: 'b', startedAt: LAST_WEEK })]);
    const t = await renderHome();
    expect(seasonHero(t)).toHaveLength(0);
    expect(t.root.findAllByProps({ testID: 'last-session-card' })).toHaveLength(0);
    expect(text(t)).not.toContain('Your 2026 season');
  });

  it('is not shown while a mow is in progress', async () => {
    setTimer(start(NOW - 60_000));
    listMows.mockResolvedValue([makeMow({ startedAt: LAST_WEEK })]);
    expect(seasonHero(await renderHome())).toHaveLength(0);
  });

  it('is not shown in season (Mar 1 to Nov 30)', async () => {
    const JULY = Date.UTC(2026, 6, 15, 12);
    jest.spyOn(Date, 'now').mockImplementation(() => JULY);
    listMows.mockResolvedValue([makeMow({ startedAt: JULY - 10 * DAY })]);
    const t = await renderHome();
    expect(seasonHero(t)).toHaveLength(0);
    expect(text(t)).not.toContain('Your 2026 season');
  });

  it('is not shown on the empty state or when the read fails', async () => {
    listMows.mockResolvedValue([]);
    expect(text(await renderHome())).not.toContain('2026 season');
    listMows.mockRejectedValue(new Error('read failed'));
    expect(text(await renderHome())).not.toContain('2026 season');
  });
});


describe('HomeScreen - pre-emergent reminder row (pre-emergent.md section 3)', () => {
  // Local-time dates: the window table is in local time.
  const JAN_15 = new Date(2027, 0, 15, 12).getTime();
  const MAR_5 = new Date(2027, 2, 5, 12).getTime();
  const MAR_1_9AM = new Date(2027, 2, 1, 9).getTime();
  const ZONED: Property = { ...PROPERTY, hardinessZone: '8a' };
  const at = (now: number) => jest.spyOn(Date, 'now').mockImplementation(() => now);
  const permission = expoReminderService.getPermission as jest.Mock;
  const request = expoReminderService.requestPermission as jest.Mock;
  const schedule = expoReminderService.schedule as jest.Mock;

  const card = (t: ReactTestRenderer) =>
    t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'pre-emergent-card');

  it('before the window: the card counts the days, asks from Remind me, and schedules Mar 1 9 AM', async () => {
    at(JAN_15);
    getProperty.mockResolvedValue(ZONED);
    listMows.mockResolvedValue([makeMow({ startedAt: JAN_15 - DAY, job: 'leaf_cleanup' })]);
    const t = await renderHome();
    expect(card(t)).toHaveLength(1);
    expect(text(t)).toContain('Pre-emergent window');
    expect(text(t)).toContain('"45"'); // Jan 15 to Mar 1
    expect(text(t)).toContain('"days"');
    expect(text(t)).toContain('Zone 8a');
    expect(text(t)).toContain('Opens Mar 1');
    expect(text(t)).toContain('Mar 1 - 25');
    expect(text(t)).not.toContain('Pre-emergent reminder'); // the old row is gone
    // Never asked on launch.
    expect(request).not.toHaveBeenCalled();
    request.mockResolvedValue('granted');
    permission.mockResolvedValue('granted');
    await pressText(t, 'Remind me');
    await act(async () => {});
    expect(request).toHaveBeenCalledTimes(1);
    expect(writeAskedYear).toHaveBeenCalledWith(2027);
    expect(schedule).toHaveBeenCalledWith(
      MAR_1_9AM,
      expect.objectContaining({ title: 'Pre-emergent window is open' }),
    );
    expect(text(t)).toContain('Reminder set');
    expect(text(t)).not.toContain('"Remind me"');
  });

  it('a set reminder says so on the card and keeps the schedule in line', async () => {
    at(JAN_15);
    permission.mockResolvedValue('granted');
    getProperty.mockResolvedValue(ZONED);
    listMows.mockResolvedValue([makeMow({ startedAt: JAN_15 - DAY })]);
    const t = await renderHome();
    expect(schedule).toHaveBeenCalledWith(MAR_1_9AM, expect.anything());
    expect(text(t)).toContain('Reminder set');
  });

  it('with no zone, asks for one in January and February', async () => {
    at(JAN_15);
    listMows.mockResolvedValue([makeMow({ startedAt: JAN_15 - DAY })]);
    const t = await renderHome();
    expect(text(t)).toContain('Set your hardiness zone to get one');
    await pressText(t, 'Pre-emergent reminder');
    expect(text(t)).toContain('PROFILE openLocation=true');
  });

  it('a denied permission or a past answer this year: the card, with no reminder line', async () => {
    at(JAN_15);
    getProperty.mockResolvedValue(ZONED);
    listMows.mockResolvedValue([makeMow({ startedAt: JAN_15 - DAY })]);
    permission.mockResolvedValue('denied');
    let t = await renderHome();
    expect(card(t)).toHaveLength(1);
    expect(text(t)).not.toContain('Remind me');
    expect(text(t)).not.toContain('Reminder set');
    permission.mockResolvedValue('undetermined');
    (readAskedYear as jest.Mock).mockResolvedValue(2027);
    t = await renderHome();
    expect(text(t)).not.toContain('Remind me');
  });

  it('once the window opens: Open now, the close date, and the card opens the Mow tab', async () => {
    at(MAR_5);
    getProperty.mockResolvedValue(ZONED);
    listMows.mockResolvedValue([makeMow({ startedAt: MAR_5 - DAY })]);
    const t = await renderHome();
    expect(text(t)).toContain('Open now');
    expect(text(t)).toContain('Closes Mar 25');
    const press = t.root.findAll(
      (n) => n.props.accessibilityHint === 'Opens the Mow tab' && typeof n.props.onPress === 'function',
    )[0];
    await act(async () => press.props.onPress());
    expect(text(t)).toContain('MOW_TAB_SCREEN');
  });

  it('a pre-emergent already down this year hides the window row', async () => {
    at(MAR_5);
    getProperty.mockResolvedValue(ZONED);
    listMows.mockResolvedValue([makeMow({ startedAt: MAR_5 - DAY, job: 'pre_emergent' })]);
    const t = await renderHome();
    expect(card(t)).toHaveLength(0);
    expect(text(t)).not.toContain('Open now');
  });

  it('is not shown while a mow is in progress', async () => {
    at(JAN_15);
    setTimer(start(JAN_15 - 60_000));
    getProperty.mockResolvedValue(ZONED);
    listMows.mockResolvedValue([makeMow({ startedAt: JAN_15 - DAY })]);
    const t = await renderHome();
    expect(card(t)).toHaveLength(0);
    expect(text(t)).not.toContain('Pre-emergent reminder');
  });

  it('in December with a session this week: next year\'s card under the Session hero', async () => {
    getProperty.mockResolvedValue(ZONED);
    listMows.mockResolvedValue([makeMow({ startedAt: THIS_WEEK })]);
    const t = await renderHome();
    expect(text(t)).not.toContain('Your 2026 season'); // the recap row is gone (D-131)
    expect(card(t)).toHaveLength(1);
    expect(text(t)).toContain('Opens Mar 1');
  });

  it('in January with a zone, the Season hero sits above the card', async () => {
    at(JAN_15);
    getProperty.mockResolvedValue(ZONED);
    listMows.mockResolvedValue([makeMow({ startedAt: new Date(2026, 9, 1).getTime() })]);
    const t = await renderHome();
    expect(card(t)).toHaveLength(1);
    expect(text(t)).toContain('Your 2026 season');
  });
});

describe('HomeScreen - grass growth card (D-115)', () => {
  const FESCUE: Property = {
    ...PROPERTY,
    zones: [{ id: 'front', name: 'Front', vertices: [], areaSqFt: 6200, grassType: 'Fescue' }],
  };
  const order = (t: ReactTestRenderer) => {
    const all = text(t);
    return ['Log a past mow', 'Grass growth'].map((s) => all.indexOf(s));
  };

  it('sits under the button stack', async () => {
    getProperty.mockResolvedValue(FESCUE);
    listMows.mockResolvedValue([makeMow({})]);
    const t = await renderHome();
    const [buttonsAt, cardAt] = order(t);
    expect(buttonsAt).toBeGreaterThan(-1);
    expect(cardAt).toBeGreaterThan(buttonsAt);
    // Loading with nothing cached: a muted dash.
    expect(text(t)).toContain('"--"');
  });

  it('shows the growth from the weather it is given', async () => {
    getProperty.mockResolvedValue(FESCUE);
    listMows.mockResolvedValue([makeMow({ startedAt: NOW - 3 * DAY })]);
    const days = [-2, -1, 0].map((n) => ({
      date: new Date(NOW + n * DAY).toLocaleDateString('en-CA'),
      highF: 78,
      lowF: 58,
    }));
    mockGrowthWeather = { phase: 'ready', cache: { fetchedAt: NOW, days }, failed: false };
    const t = await renderHome();
    expect(text(t)).toContain('"3.0"');
    expect(text(t)).toContain('Log 3 more mows to learn your pace');
  });

  it('with a usual, reads Next mow and the day (D-131)', async () => {
    getProperty.mockResolvedValue(FESCUE);
    listMows.mockResolvedValue([2, 6, 10, 14].map((n) => makeMow({ startedAt: NOW - n * DAY })));
    const days = Array.from({ length: 30 }, (_, i) => i - 14).map((n) => ({
      date: new Date(NOW + n * DAY).toLocaleDateString('en-CA'),
      highF: 78,
      lowF: 58,
    }));
    mockGrowthWeather = { phase: 'ready', cache: { fetchedAt: NOW, days }, failed: false };
    const t = await renderHome();
    expect(text(t)).toContain('Next mow');
    expect(text(t)).toContain('4.0 growing days');
    expect(text(t)).not.toContain('Grass growth');
  });

  it('with no lawn, links to lawn drawing', async () => {
    getProperty.mockResolvedValue(NO_LAWN);
    listMows.mockResolvedValue([makeMow({})]);
    const t = await renderHome();
    await pressText(t, 'Draw your lawn to see grass growth');
    expect(text(t)).toContain('LAWN_DRAW p1 create');
  });

  it('Try again retries the weather', async () => {
    getProperty.mockResolvedValue(FESCUE);
    listMows.mockResolvedValue([makeMow({})]);
    mockGrowthWeather = { phase: 'failed' };
    const t = await renderHome();
    await pressText(t, 'Try again');
    expect(mockGrowthRetry).toHaveBeenCalled();
  });

  it('sends no weather request when the card cannot show growth', async () => {
    getProperty.mockResolvedValue(PROPERTY); // zones with no grass type
    listMows.mockResolvedValue([makeMow({})]);
    await renderHome();
    expect(mockGrowthActive).not.toContain(true);

    mockGrowthActive.length = 0;
    getProperty.mockResolvedValue(FESCUE);
    await renderHome();
    expect(mockGrowthActive).toContain(true);
  });

  it('is not shown when the log holds no mow (only a leaf cleanup)', async () => {
    getProperty.mockResolvedValue(FESCUE);
    listMows.mockResolvedValue([makeMow({ job: 'leaf_cleanup' })]);
    const t = await renderHome();
    expect(text(t)).not.toContain('Grass growth');
    expect(mockGrowthActive).not.toContain(true);
  });

  it('is not shown on the empty state or while a mow is in progress', async () => {
    getProperty.mockResolvedValue(FESCUE);
    listMows.mockResolvedValue([]);
    expect(text(await renderHome())).not.toContain('Grass growth');

    setTimer(start(NOW - 60_000));
    listMows.mockResolvedValue([makeMow({ startedAt: LONG_AGO })]);
    expect(text(await renderHome())).not.toContain('Grass growth');
  });
});

describe('HomeScreen - Monthly Yard Report card (D-120)', () => {
  // NOW is Dec 2: November is the report month.
  const NOV = [
    makeMow({ id: 'n1', startedAt: TWO_WEEKS_AGO, hocInches: 3.5 }),
    makeMow({ id: 'n2', startedAt: LAST_WEEK, hocInches: 3.5 }),
  ];

  it('shows under the buttons with the month, the headline, and the season line', async () => {
    listMows.mockResolvedValue(NOV);
    const t = await renderHome();
    const all = text(t);
    expect(all).toContain('November report');
    expect(all).toContain('2 mows - 7 days apart');
    expect(all).toContain('Season so far: 2 mows - 1.4 hours');
    expect(all.indexOf('November report')).toBeGreaterThan(all.indexOf('Start mow'));
    await pressText(t, 'See your report');
    expect(text(t)).toContain('YARD_REPORT_SCREEN');
  });

  it('dismissing stores the month and hides the card', async () => {
    listMows.mockResolvedValue(NOV);
    const t = await renderHome();
    (readDismissedMonth as jest.Mock).mockResolvedValue('2026-11');
    const close = t.root.findAll(
      (n) => n.props.accessibilityLabel === 'Dismiss report' && typeof n.props.onPress === 'function',
    )[0];
    await act(async () => {
      close.props.onPress();
    });
    await act(async () => {});
    expect(writeDismissedMonth).toHaveBeenCalledWith('2026-11');
    expect(text(t)).not.toContain('November report');
  });

  it('not for a dismissed month, after the 10th, with one mow, or while a mow runs', async () => {
    listMows.mockResolvedValue(NOV);
    (readDismissedMonth as jest.Mock).mockResolvedValue('2026-11');
    expect(text(await renderHome())).not.toContain('November report');

    (readDismissedMonth as jest.Mock).mockResolvedValue('2026-10');
    expect(text(await renderHome())).toContain('November report');

    (Date.now as jest.Mock).mockImplementation(() => new Date(2026, 11, 11, 9).getTime());
    expect(text(await renderHome())).not.toContain('November report');
    (Date.now as jest.Mock).mockImplementation(() => NOW);

    listMows.mockResolvedValue([NOV[0]]);
    expect(text(await renderHome())).not.toContain('November report');

    listMows.mockResolvedValue(NOV);
    setTimer(start(NOW - 60_000));
    expect(text(await renderHome())).not.toContain('November report');
  });

  it('schedules the notification once this month has 2 mows and permission is granted', async () => {
    (expoReminderService.getPermission as jest.Mock).mockResolvedValue('granted');
    listMows.mockResolvedValue([makeMow({ id: 'd1', startedAt: THIS_WEEK }), makeMow({ id: 'd2', startedAt: NOW - 3600_000 })]);
    await renderHome();
    expect(expoReminderService.scheduleReport).toHaveBeenCalledWith(
      new Date(2027, 0, 1, 9).getTime(),
      { title: 'Your December yard report', body: 'See how December stacked up: mows, gaps, and height of cut.' },
    );
    listMows.mockResolvedValue([makeMow({ id: 'd1', startedAt: THIS_WEEK })]);
    await renderHome();
    expect(expoReminderService.cancelReport).toHaveBeenCalled();
  });
});

describe('HomeScreen - Season card (D-131)', () => {
  const JULY = new Date(2026, 6, 15, 12).getTime();

  it('in season: the year\'s mows, hours, one bar per mow, opens Statistics', async () => {
    jest.spyOn(Date, 'now').mockImplementation(() => JULY);
    listMows.mockResolvedValue([
      makeMow({ id: 'a', startedAt: JULY - DAY }),
      makeMow({ id: 'b', startedAt: JULY - 8 * DAY }),
      makeMow({ id: 'l', startedAt: JULY - 9 * DAY, job: 'leaf_cleanup' }),
    ]);
    const t = await renderHome();
    expect(text(t)).toContain('2026 season');
    const card = t.root.findAll((n) => n.props.testID === 'season-card' && n.props.onPress)[0];
    expect(card.props.accessibilityLabel).toBe('2026 season. 2 mows, 1.4 hours');
    expect(t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'season-bar')).toHaveLength(1);
    await act(async () => card.props.onPress());
    expect(text(t)).toContain('STATISTICS');
  });

  it('not in December (the recap row owns the winter)', async () => {
    listMows.mockResolvedValue([makeMow({})]);
    const t = await renderHome();
    expect(t.root.findAll((n) => n.props.testID === 'season-card')).toHaveLength(0);
  });
});
