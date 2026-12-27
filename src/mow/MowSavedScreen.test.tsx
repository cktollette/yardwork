import { Alert, StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { LinearGradient } from 'react-native-svg';
import ErrorState from '../components/ErrorState';
import Pill from '../components/Pill';
import StatRow from '../components/StatRow';
import StreakRing from '../components/StreakRing';
import type { Mow, Zone } from './models';
import MowSavedScreen from './MowSavedScreen';

jest.mock('./asyncStorageRepositories', () => ({
  mowRepository: { listMows: jest.fn() },
  propertyRepository: { getOrCreateDefault: jest.fn() },
}));
// The nudge's rule is unit-tested in prompts.test; here the real predicate
// runs and only the storage flags are stubbed.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../lawn/prompts', () => ({
  ...jest.requireActual('../lawn/prompts'),
  isThirdMowPromptDismissed: jest.fn(),
  dismissThirdMowPrompt: jest.fn(),
}));
// Faithful focus effect (see useAsyncResource.test).
jest.mock('@react-navigation/native', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const React = require('react');
  return {
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(() => cb(), [cb]),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
// Apple's prompt is a native module: the real rule runs, the service is a stub.
jest.mock('../rating', () => ({
  ...jest.requireActual('../rating/ratingAsk'),
  ratingService: { isAvailable: jest.fn(), request: jest.fn() },
}));
// The share preview is covered by its own tests; a marker keeps this one free
// of view-shot and the native share sheet.
jest.mock('../share/ShareCardModal', () => {
  const { Text: MockText } = require('react-native');
  return {
    __esModule: true,
    default: ({ model }: { model: { heroValue: string; stats: { value: string; label: string }[] } }) => (
      <MockText>{`SHARE_MODAL ${model.heroValue}${model.stats.filter((c) => c.label === 'temp').map((c) => ` ${c.value}`).join('')}`}</MockText>
    ),
  };
});

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { mowRepository, propertyRepository } = require('./asyncStorageRepositories');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const prompts = require('../lawn/prompts');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { ratingService } = require('../rating');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const AsyncStorage = require('@react-native-async-storage/async-storage');

const navigation = { navigate: jest.fn(), popTo: jest.fn(), replace: jest.fn(), goBack: jest.fn() };

const DAY = 86_400_000;
const WEEK = 7 * DAY;
// A Wednesday, mid ISO week.
const NOW = Date.parse('2026-11-25T15:00:00Z');

const ZONES = [
  { id: 'z1', name: 'Front', areaSqFt: 2100, vertices: [] },
  { id: 'z2', name: 'Back', areaSqFt: 4100, vertices: [] },
] as Zone[]; // 6,200 sq ft
const LAWN = { id: 'prop-1', zones: ZONES };
const NO_LAWN = { id: 'prop-1', zones: [] };

function mow(over: Partial<Mow> = {}): Mow {
  return {
    id: 'mow-1',
    propertyId: 'prop-1',
    startedAt: NOW - 3_600_000,
    endedAt: NOW,
    durationSeconds: 2538, // 42:18
    ...over,
  };
}

async function renderSaved(mowId = 'mow-1'): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <MowSavedScreen navigation={navigation as never} route={{ params: { mowId } } as never} />,
    );
  });
  await act(async () => {});
  return tree;
}
const renderSavedScreen = () => renderSaved();
const texts = (tree: ReactTestRenderer): string[] =>
  tree.root
    .findAll((n) => (n.type as unknown) === 'Text')
    .map((n) => [n.props.children].flat().join(''));
async function pressButton(tree: ReactTestRenderer, label: string): Promise<void> {
  await act(async () => {
    tree.root.findByProps({ label }).props.onPress();
  });
}
function alertButtons(): { text: string; onPress: () => void }[] {
  const calls = (Alert.alert as jest.Mock).mock.calls;
  return calls[calls.length - 1][2];
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
  mowRepository.listMows.mockResolvedValue([mow()]);
  propertyRepository.getOrCreateDefault.mockResolvedValue(LAWN);
  prompts.isThirdMowPromptDismissed.mockResolvedValue(true);
  prompts.dismissThirdMowPrompt.mockResolvedValue(undefined);
  ratingService.isAvailable.mockResolvedValue(true);
  ratingService.request.mockResolvedValue(undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('MowSavedScreen - celebration', () => {
  it('streak of 1: full 156 ring, WEEK STREAK, Mow saved, and the starter line', async () => {
    const tree = await renderSaved();
    const ring = tree.root.findByType(StreakRing);
    expect(ring.props).toMatchObject({ value: 1, size: 156, band: 14, full: true });
    expect(tree.root.findAllByType(LinearGradient)).toHaveLength(1); // gradient = full

    const all = texts(tree);
    expect(all).toContain('WEEK STREAK');
    expect(all).toContain('Mow saved');
    expect(all).toContain('Your streak starts now.');
    const title = tree.root.findAll(
      (n) => (n.type as unknown) === 'Text' && n.props.children === 'Mow saved',
    )[0];
    expect(StyleSheet.flatten(title.props.style)).toMatchObject({ fontSize: 32, fontWeight: '700' });
  });

  it('streak of N: N weeks in a row', async () => {
    mowRepository.listMows.mockResolvedValue([
      mow(),
      mow({ id: 'a', startedAt: NOW - WEEK }),
      mow({ id: 'b', startedAt: NOW - 2 * WEEK }),
      mow({ id: 'c', startedAt: NOW - 3 * WEEK }),
    ]);
    const tree = await renderSaved();
    expect(tree.root.findByType(StreakRing).props).toMatchObject({ value: 4, full: true });
    expect(texts(tree)).toContain('4 weeks in a row. Your lawn is on a run.');
  });

  it('streak of 0 (an old-dated mow): empty ring and the logged line', async () => {
    mowRepository.listMows.mockResolvedValue([
      mow({ startedAt: NOW - 6 * WEEK, endedAt: NOW - 6 * WEEK + 60_000 }),
    ]);
    const tree = await renderSaved();
    expect(tree.root.findByType(StreakRing).props).toMatchObject({ value: 0, full: false });
    expect(tree.root.findAllByType(LinearGradient)).toHaveLength(0);
    expect(texts(tree)).toContain('Logged. Mow this week to start a streak.');
  });

  it('has one filled button (Share mow) and a text Done', async () => {
    const tree = await renderSaved();
    expect(tree.root.findByProps({ label: 'Share mow' }).props.variant).toBe('primary');
    expect(tree.root.findByProps({ label: 'Done' }).props.variant).toBe('text');
    expect(tree.root.findAllByProps({ variant: 'primary' })).toHaveLength(1);
  });

  it('is ASCII only', async () => {
    const tree = await renderSaved();
    expect(/[^\x00-\x7F]/.test(texts(tree).join(' '))).toBe(false);
  });
});

describe('MowSavedScreen - stat row', () => {
  const cells = (tree: ReactTestRenderer) => tree.root.findByType(StatRow).props.cells;

  it('shows time and sq ft; miles is absent until activity lands', async () => {
    expect(cells(await renderSaved())).toEqual([
      { value: '42:18', label: 'time' },
      { value: '6,200', label: 'sq ft' },
    ]);
  });

  it('shows all three cells when activity exists', async () => {
    mowRepository.listMows.mockResolvedValue([
      mow({ activity: { steps: 4000, distanceMi: 1.87, capturedAt: 'x' } }),
    ]);
    expect(cells(await renderSaved()).map((c: { label: string }) => c.label)).toEqual([
      'time',
      'sq ft',
      'miles',
    ]);
  });

  it('omits sq ft with no lawn: a lone time cell, never a placeholder', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(NO_LAWN);
    const tree = await renderSaved();
    expect(cells(tree)).toEqual([{ value: '42:18', label: 'time' }]);
    expect(texts(tree).join(' ')).not.toContain('sq ft');
    expect(texts(tree)).not.toContain('--');
  });
});

describe('MowSavedScreen - best pace pill', () => {
  // Whole lawn 6,200 sq ft: 62 min -> 100, 50 min -> 124, 45 min -> 137.8.
  const earlier = [
    mow({ id: 'e1', startedAt: NOW - WEEK, durationSeconds: 3720 }),
    mow({ id: 'e2', startedAt: NOW - 2 * WEEK, durationSeconds: 3000 }),
    mow({ id: 'e3', startedAt: NOW - 3 * WEEK, durationSeconds: 2700 }),
  ];

  it('shows a positive pill when this mow beats 3 earlier rates', async () => {
    mowRepository.listMows.mockResolvedValue([mow({ durationSeconds: 2520 }), ...earlier]);
    const pill = (await renderSaved()).root.findByType(Pill);
    expect(pill.props).toMatchObject({ label: 'Best pace yet - 148 sq ft/min', tone: 'positive' });
  });

  it('shows no pill on an equal rate, with too little history, or with no lawn', async () => {
    mowRepository.listMows.mockResolvedValue([mow({ durationSeconds: 2700 }), ...earlier]);
    expect((await renderSaved()).root.findAllByType(Pill)).toHaveLength(0);

    mowRepository.listMows.mockResolvedValue([mow({ durationSeconds: 600 }), ...earlier.slice(1)]);
    expect((await renderSaved()).root.findAllByType(Pill)).toHaveLength(0);

    mowRepository.listMows.mockResolvedValue([mow({ durationSeconds: 600 }), ...earlier]);
    propertyRepository.getOrCreateDefault.mockResolvedValue(NO_LAWN);
    expect((await renderSaved()).root.findAllByType(Pill)).toHaveLength(0);
  });
});

describe('MowSavedScreen - Share mow', () => {
  it('opens the existing share card for THIS mow', async () => {
    mowRepository.listMows.mockResolvedValue([
      mow({ id: 'newer', durationSeconds: 60 }),
      mow(), // the saved one is not necessarily the newest
    ]);
    const tree = await renderSaved();
    expect(texts(tree).join(' ')).not.toContain('SHARE_MODAL');
    await pressButton(tree, 'Share mow');
    expect(texts(tree)).toContain('SHARE_MODAL 42:18');
    expect(navigation.popTo).not.toHaveBeenCalled();
  });
});

describe('MowSavedScreen - late weather and activity', () => {
  const weather = { tempF: 58, condition: 'Clear', capturedAt: 'x' };

  it('Share re-reads the mow, so weather attached after mount reaches the card', async () => {
    const tree = await renderSaved(); // first read: no weather yet
    mowRepository.listMows.mockResolvedValue([mow({ weather: weather as never })]);

    await pressButton(tree, 'Share mow');
    expect(texts(tree)).toContain('SHARE_MODAL 42:18 58F');
  });

  it('Share falls back to the held data when the re-read fails (logged, not thrown)', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const tree = await renderSaved();
    mowRepository.listMows.mockRejectedValue(new Error('disk'));

    await pressButton(tree, 'Share mow');
    expect(texts(tree)).toContain('SHARE_MODAL 42:18');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('share re-read failed'));
  });

  it('reloads once about 4 seconds after mount so a fast attach shows in the cells', async () => {
    jest.useFakeTimers({ doNotFake: ['Date'] });
    try {
      const tree = await renderSaved();
      const labels = () =>
        tree.root.findByType(StatRow).props.cells.map((c: { label: string }) => c.label);
      expect(labels()).toEqual(['time', 'sq ft']);
      expect(mowRepository.listMows).toHaveBeenCalledTimes(1);

      mowRepository.listMows.mockResolvedValue([
        mow({ activity: { steps: 4000, distanceMi: 1.87, capturedAt: 'x' } }),
      ]);
      await act(async () => {
        jest.advanceTimersByTime(3999);
      });
      expect(mowRepository.listMows).toHaveBeenCalledTimes(1);
      await act(async () => {
        jest.advanceTimersByTime(1);
      });
      await act(async () => {});
      expect(labels()).toEqual(['time', 'sq ft', 'miles']);

      await act(async () => {
        jest.advanceTimersByTime(20_000);
      });
      expect(mowRepository.listMows).toHaveBeenCalledTimes(2); // once, not polling
    } finally {
      jest.useRealTimers();
    }
  });

  it('clears the pending reload on unmount', async () => {
    jest.useFakeTimers({ doNotFake: ['Date'] });
    try {
      const tree = await renderSaved();
      act(() => tree.unmount());
      await act(async () => {
        jest.advanceTimersByTime(10_000);
      });
      expect(mowRepository.listMows).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('MowSavedScreen - Done', () => {
  it('pops to the existing Tabs route on the Log tab (popTo, never navigate)', async () => {
    const tree = await renderSaved();
    await pressButton(tree, 'Done');

    expect(navigation.popTo).toHaveBeenCalledTimes(1);
    expect(navigation.popTo).toHaveBeenCalledWith('Tabs', { screen: 'Log' });
    // navigate('Tabs', ...) from a pushed screen would push a duplicate Tabs.
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  describe('when the third-mow trace-your-lawn nudge is due', () => {
    beforeEach(() => {
      // Three mows, no lawn, never dismissed.
      mowRepository.listMows.mockResolvedValue([
        mow(),
        mow({ id: 'a', startedAt: NOW - WEEK }),
        mow({ id: 'b', startedAt: NOW - 2 * WEEK }),
      ]);
      propertyRepository.getOrCreateDefault.mockResolvedValue(NO_LAWN);
      prompts.isThirdMowPromptDismissed.mockResolvedValue(false);
    });

    it('is not shown on top of the celebration', async () => {
      await renderSaved();
      expect(Alert.alert).not.toHaveBeenCalled();
      expect(prompts.dismissThirdMowPrompt).not.toHaveBeenCalled();
    });

    it('fires from Done, once, and waits for the choice before leaving', async () => {
      const tree = await renderSaved();
      await pressButton(tree, 'Done');

      expect(prompts.dismissThirdMowPrompt).toHaveBeenCalledTimes(1); // never returns
      const [title, body] = (Alert.alert as jest.Mock).mock.calls[0];
      expect(title).toBe('Trace your lawn?');
      expect(body).toBe('Trace your lawn once to unlock area and efficiency stats.');
      expect(alertButtons().map((b) => b.text)).toEqual(['Not now', 'Trace lawn']);
      expect(navigation.popTo).not.toHaveBeenCalled();

      // A second tap while the alert is up stacks nothing.
      await pressButton(tree, 'Done');
      expect(Alert.alert).toHaveBeenCalledTimes(1);
    });

    it('"Not now" pops to the Log tab', async () => {
      const tree = await renderSaved();
      await pressButton(tree, 'Done');
      alertButtons().find((b) => b.text === 'Not now')!.onPress();

      expect(navigation.popTo).toHaveBeenCalledWith('Tabs', { screen: 'Log' });
      expect(navigation.navigate).not.toHaveBeenCalled();
    });

    it('"Trace lawn" replaces this screen with the lawn editor in create mode', async () => {
      const tree = await renderSaved();
      await pressButton(tree, 'Done');
      alertButtons().find((b) => b.text === 'Trace lawn')!.onPress();

      expect(navigation.replace).toHaveBeenCalledWith('LawnDraw', {
        propertyId: 'prop-1',
        mode: 'create',
      });
      expect(navigation.popTo).not.toHaveBeenCalled();
    });
  });

  it('does not nudge when a lawn is drawn, when dismissed, or under three mows', async () => {
    const three = [mow(), mow({ id: 'a' }), mow({ id: 'b' })];

    mowRepository.listMows.mockResolvedValue(three);
    prompts.isThirdMowPromptDismissed.mockResolvedValue(false);
    await pressButton(await renderSaved(), 'Done'); // lawn drawn

    propertyRepository.getOrCreateDefault.mockResolvedValue(NO_LAWN);
    prompts.isThirdMowPromptDismissed.mockResolvedValue(true);
    await pressButton(await renderSaved(), 'Done'); // already dismissed

    mowRepository.listMows.mockResolvedValue(three.slice(0, 2));
    prompts.isThirdMowPromptDismissed.mockResolvedValue(false);
    await pressButton(await renderSaved(), 'Done'); // only two mows

    expect(Alert.alert).not.toHaveBeenCalled();
    expect(navigation.popTo).toHaveBeenCalledTimes(3);
  });
});

describe('MowSavedScreen - failed read', () => {
  it('renders ErrorState with Retry, and Done still leaves for the Log', async () => {
    mowRepository.listMows.mockRejectedValue(new Error('disk'));
    const tree = await renderSaved();

    expect(tree.root.findAllByType(ErrorState)).toHaveLength(1);
    expect(tree.root.findAllByType(StreakRing)).toHaveLength(0);

    await pressButton(tree, 'Done');
    expect(navigation.popTo).toHaveBeenCalledWith('Tabs', { screen: 'Log' });
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('Retry reloads into the celebration', async () => {
    mowRepository.listMows.mockRejectedValueOnce(new Error('disk'));
    const tree = await renderSaved();
    expect(tree.root.findAllByType(ErrorState)).toHaveLength(1);

    await pressButton(tree, 'Retry');
    await act(async () => {});
    expect(tree.root.findAllByType(ErrorState)).toHaveLength(0);
    expect(texts(tree)).toContain('Mow saved');
  });

  it('treats a saved mow missing from the log as a failed read, not an empty state', async () => {
    const tree = await renderSaved('ghost');
    expect(tree.root.findAllByType(ErrorState)).toHaveLength(1);
    expect(tree.root.findByProps({ label: 'Done' })).toBeTruthy();
  });
});

describe('MowSavedScreen - leaf cleanup', () => {
  it('celebrates a leaf cleanup by name, with the streak ring and its own share button', async () => {
    mowRepository.listMows.mockResolvedValue([mow({ job: 'leaf_cleanup' })]);
    const tree = await renderSaved();

    expect(tree.root.findByType(StreakRing).props).toMatchObject({ value: 1, full: true });
    const all = texts(tree);
    expect(all).toContain('Leaf cleanup saved');
    expect(all).not.toContain('Mow saved');
    expect(all).toContain('Your streak starts now.');
    expect(tree.root.findByProps({ label: 'Share leaf cleanup' }).props.variant).toBe('primary');
    expect(tree.root.findAllByProps({ label: 'Share mow' })).toHaveLength(0);
  });
});

describe('MowSavedScreen - season opener', () => {
  // Only a January to June pre-emergent opens the season (D-119): pin the
  // clock to a spring Wednesday.
  const SPRING = Date.parse('2026-03-11T15:00:00Z');
  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(SPRING);
  });
  afterEach(() => {
    (Date.now as jest.Mock).mockRestore();
  });

  it('the first pre-emergent of the year opens the season and shares a SEASON OPEN card', async () => {
    const opener = mow({ job: 'pre_emergent', startedAt: SPRING - 3_600_000, endedAt: SPRING });
    mowRepository.listMows.mockResolvedValue([
      opener,
      mow({ id: 'old', startedAt: SPRING - WEEK, endedAt: SPRING - WEEK + 1 }),
    ]);
    const tree = await renderSaved();
    const shown = texts(tree);
    expect(shown).toEqual(
      expect.arrayContaining(['SEASON WEEK', '2026 season open', 'Your streak starts fresh today.']),
    );
    expect(shown).not.toContain('WEEK STREAK');
    await pressButton(tree, 'Share season open');
    expect(texts(tree)).toContain('SHARE_MODAL 2026');
  });

  it('a fall pre-emergent keeps the standard screen', async () => {
    // NOW is late November: an ordinary pre-emergent, not an opener.
    (Date.now as jest.Mock).mockReturnValue(NOW);
    const fall = mow({ job: 'pre_emergent' });
    mowRepository.listMows.mockResolvedValue([fall]);
    const tree = await renderSaved();
    expect(texts(tree)).not.toContain('SEASON WEEK');
    expect(texts(tree)).toContain('Pre-emergent saved');
  });

  it('a mow keeps the standard screen', async () => {
    const tree = await renderSaved();
    expect(texts(tree)).toContain('WEEK STREAK');
    expect(texts(tree)).toContain('Mow saved');
  });
});

describe('MowSavedScreen - rating ask (item 24)', () => {
  const three = [mow(), mow({ id: 'b' }), mow({ id: 'c' })];
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.useFakeTimers({ doNotFake: ['Date'] });
  });
  const mounted: ReactTestRenderer[] = [];
  const renderSaved = async () => {
    const tree = await renderSavedScreen();
    mounted.push(tree);
    return tree;
  };
  afterEach(() => {
    act(() => mounted.splice(0).forEach((t) => t.unmount()));
    jest.useRealTimers();
  });
  const wait = async (ms: number) =>
    act(async () => {
      jest.advanceTimersByTime(ms);
    });

  it('asks once, a beat after the third saved mow, and records it first', async () => {
    mowRepository.listMows.mockResolvedValue(three);
    const tree = await renderSaved();
    expect(ratingService.request).not.toHaveBeenCalled();
    await wait(1500);
    await act(async () => {});
    expect(ratingService.request).toHaveBeenCalledTimes(1);
    expect(JSON.parse(await AsyncStorage.getItem('@yardwork/rating-asked'))).toEqual({
      v: 1,
      askedAt: NOW,
    });
    // The next save does not ask again.
    await renderSaved();
    await wait(1500);
    await act(async () => {});
    expect(ratingService.request).toHaveBeenCalledTimes(1);
  });

  it('leaving before the beat cancels the ask; it stays due', async () => {
    mowRepository.listMows.mockResolvedValue(three);
    const tree = await renderSaved();
    await wait(500);
    act(() => tree.unmount());
    mounted.splice(mounted.indexOf(tree), 1);
    await wait(2000);
    expect(ratingService.isAvailable).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem('@yardwork/rating-asked')).toBeNull();
  });

  it('a Share tap during the re-read still blocks the ask', async () => {
    mowRepository.listMows.mockResolvedValue(three);
    const tree = await renderSaved();
    // The share re-read hangs past the beat.
    let release!: (v: Mow[]) => void;
    mowRepository.listMows.mockReturnValueOnce(new Promise<Mow[]>((r) => (release = r)));
    await wait(1300);
    act(() => {
      void tree.root.findByProps({ label: 'Share mow' }).props.onPress();
    });
    await wait(500);
    await act(async () => release(three));
    expect(ratingService.request).not.toHaveBeenCalled();
  });

  it('a tap between the availability check and the record wins', async () => {
    mowRepository.listMows.mockResolvedValue(three);
    let available!: (v: boolean) => void;
    ratingService.isAvailable.mockReturnValue(new Promise<boolean>((r) => (available = r)));
    const tree = await renderSaved();
    await wait(1500);
    await pressButton(tree, 'Done');
    await act(async () => available(true));
    expect(ratingService.request).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem('@yardwork/rating-asked')).toBeNull();
  });

  it('does not ask before the third mow; leaf cleanups and pre-emergents do not count', async () => {
    mowRepository.listMows.mockResolvedValue([
      mow(),
      mow({ id: 'b' }),
      mow({ id: 'l', job: 'leaf_cleanup' }),
      mow({ id: 'p', job: 'pre_emergent' }),
    ]);
    await renderSaved();
    await wait(2000);
    expect(ratingService.request).not.toHaveBeenCalled();
  });

  it('never over the share sheet or on the way out; it stays due', async () => {
    mowRepository.listMows.mockResolvedValue(three);
    let tree = await renderSaved();
    await pressButton(tree, 'Share mow');
    await wait(1500);
    expect(ratingService.request).not.toHaveBeenCalled();
    tree = await renderSaved();
    await pressButton(tree, 'Done');
    await wait(1500);
    expect(ratingService.request).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem('@yardwork/rating-asked')).toBeNull();
  });

  it('never after a failed read, even once Retry succeeds', async () => {
    mowRepository.listMows.mockRejectedValueOnce(new Error('disk'));
    mowRepository.listMows.mockResolvedValue(three);
    const tree = await renderSaved();
    await pressButton(tree, 'Retry');
    await act(async () => {});
    await wait(2000);
    expect(ratingService.request).not.toHaveBeenCalled();
  });

  it('an unavailable prompt is not recorded, so it stays due', async () => {
    ratingService.isAvailable.mockResolvedValue(false);
    mowRepository.listMows.mockResolvedValue(three);
    await renderSaved();
    await wait(1500);
    await act(async () => {});
    expect(ratingService.request).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem('@yardwork/rating-asked')).toBeNull();
  });
});
