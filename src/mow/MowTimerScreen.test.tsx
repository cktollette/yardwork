import { Alert, Modal, StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import MowTimerScreen from './MowTimerScreen';
import HocField from './HocField';
import type { TimerState } from './mowSegments';
import { colors } from '../theme';

// No onboarding Alert: pretend it's dismissed and the lawn is drawn. First-mow
// sheet defaults OFF (dismissed) so the transition tests aren't affected; the
// dedicated test below flips it on.
jest.mock('../lawn/prompts', () => ({
  shouldShowOnboarding: jest.fn(() => false),
  isOnboardingDismissed: jest.fn(() => Promise.resolve(true)),
  dismissOnboarding: jest.fn(),
  hasLawn: jest.fn(() => true),
  isFirstMowSheetDismissed: jest.fn(() => Promise.resolve(true)),
  dismissFirstMowSheet: jest.fn(),
  shouldShowFirstMowSheet: jest.fn(() => false),
}));
// eslint-disable-next-line @typescript-eslint/no-var-requires
const prompts = require('../lawn/prompts');
jest.mock('./asyncStorageRepositories', () => ({
  propertyRepository: {
    getOrCreateDefault: jest.fn(() => Promise.resolve({ id: 'prop-1', zones: [] })),
  },
  // The Ready sub line reads the newest mow; no mows by default.
  mowRepository: {
    listMows: jest.fn(() => Promise.resolve([])),
    stageBeforePhoto: jest.fn(async (uri: string) => `file:///app/mow-photos/${uri.split('/').pop()}`),
    releaseStagedPhoto: jest.fn(async () => undefined),
  },
}));
// Smart checklists read the lawn, Garage, and weather cache; none by default.
jest.mock('../checklist/loadChecklist', () => ({ loadChecklist: jest.fn(async () => []) }));
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { loadChecklist: mockLoadChecklist } = require('../checklist/loadChecklist');
// The Before you mow card opens Klippa's camera (D-124).
jest.mock('../camera/lawnCamera', () => ({ takeLawnPhoto: jest.fn() }));
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { takeLawnPhoto: mockTakeLawnPhoto } = require('../camera/lawnCamera');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { mowRepository } = require('./asyncStorageRepositories');
// The screen is a tab; it only ticks while focused. No navigator here, so the
// focus state is driven directly. useFocusEffect is the faithful effect-based
// stand-in used by the useAsyncResource tests.
let mockFocused = true;
jest.mock('@react-navigation/native', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const React = require('react');
  return {
    useIsFocused: () => mockFocused,
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(() => cb(), [cb]),
  };
});
// The screen has no header, so it pads its own top inset. No provider here.
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('./timerStorage', () => ({
  loadTimerState: jest.fn(),
  saveTimerState: jest.fn(),
  clearTimerState: jest.fn(async () => undefined),
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const timerStorage = require('./timerStorage');
import {
  __resetInProgressTimerStoreForTests,
  publishTimerCleared,
} from './useInProgressTimer';

const navigation = { navigate: jest.fn() };
const T0 = 1_700_000_000_000;
let NOW = T0;

async function renderTimer(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<MowTimerScreen navigation={navigation as never} route={{} as never} />);
  });
  await act(async () => {}); // flush store hydrate + onboarding effects
  return tree;
}

function press(tree: ReactTestRenderer, label: string): void {
  act(() => {
    tree.root.findByProps({ accessibilityLabel: label }).props.onPress();
  });
}
function has(tree: ReactTestRenderer, label: string): boolean {
  return tree.root.findAllByProps({ accessibilityLabel: label }).length > 0;
}
function labelText(tree: ReactTestRenderer): string {
  return JSON.stringify(tree.toJSON());
}
/** Every Text node's content, in order. */
function texts(tree: ReactTestRenderer): string[] {
  return tree.root
    .findAll((n) => (n.type as unknown) === 'Text')
    .map((n) => [n.props.children].flat().join(''));
}
/** The status pip's host node, or undefined when there is none. */
function pip(tree: ReactTestRenderer) {
  return tree.root.findAll(
    (n) => typeof n.type === 'string' && n.props.testID === 'status-pip',
  )[0];
}
/** Resolved rest style of a round control. */
function circleStyle(tree: ReactTestRenderer, label: string) {
  return StyleSheet.flatten(
    tree.root.findByProps({ accessibilityLabel: label }).props.style({ pressed: false }),
  );
}
function circleLabelStyle(tree: ReactTestRenderer, label: string) {
  return StyleSheet.flatten(
    tree.root
      .findByProps({ accessibilityLabel: label })
      .findAll((n) => (n.type as unknown) === 'Text')[0].props.style,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  // Fake timers so the running-timer's cosmetic 1s interval never fires
  // uncontrolled (and can't re-render after teardown). Date stays real so the
  // Date.now spy below drives the clock.
  jest.useFakeTimers({ doNotFake: ['Date'] });
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(Date, 'now').mockImplementation(() => NOW);
  NOW = T0;
  timerStorage.loadTimerState.mockResolvedValue(null); // idle by default
  mowRepository.listMows.mockResolvedValue([]);
  mockFocused = true;
  // The screen reads the shared in-progress store (a module singleton): reset
  // it so each test hydrates fresh from the mocked storage above.
  __resetInProgressTimerStoreForTests();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('MowTimerScreen — pause / resume / finish', () => {
  it('idle → Start persists a running state and shows Pause', async () => {
    const tree = await renderTimer();
    expect(has(tree, 'Start')).toBe(true);

    press(tree, 'Start');

    expect(timerStorage.saveTimerState).toHaveBeenCalledWith({ segments: [], runningSince: T0 });
    expect(has(tree, 'Pause')).toBe(true);
    expect(has(tree, 'Finish')).toBe(false); // Finish is offered once paused
    expect(has(tree, 'Finalize')).toBe(false); // renamed everywhere
    expect(labelText(tree)).not.toContain('Finalize');
    expect(texts(tree)).toContain('MOWING');
  });

  it('Pause closes the segment, persists paused state, and freezes the label', async () => {
    const tree = await renderTimer();
    press(tree, 'Start'); // running at T0
    NOW = T0 + 120_000; // 2 minutes of mowing
    press(tree, 'Pause');

    expect(timerStorage.saveTimerState).toHaveBeenLastCalledWith({
      segments: [{ startedAt: T0, endedAt: T0 + 120_000 }],
      runningSince: null,
    });
    expect(texts(tree)).toContain('PAUSED');
    expect(has(tree, 'Resume')).toBe(true);
    expect(has(tree, 'Finish')).toBe(true);
    // Frozen active duration = 2:00.
    expect(labelText(tree)).toContain('02:00');
  });

  it('Resume opens a new interval (persists a running state)', async () => {
    const tree = await renderTimer();
    press(tree, 'Start');
    NOW = T0 + 120_000;
    press(tree, 'Pause');
    NOW = T0 + 600_000; // 8-min phone call
    press(tree, 'Resume');

    expect(timerStorage.saveTimerState).toHaveBeenLastCalledWith({
      segments: [{ startedAt: T0, endedAt: T0 + 120_000 }],
      runningSince: T0 + 600_000,
    });
    expect(texts(tree)).toContain('MOWING');
  });

  it('Pause then Finish hands a draft to Save (active duration) and clears', async () => {
    // The record screen offers Finish only once paused; finishing a RUNNING mow
    // is the banner's job (covered in MowInProgressBanner.test).
    const tree = await renderTimer();
    press(tree, 'Start');
    NOW = T0 + 1800_000; // 30 min
    press(tree, 'Pause');
    press(tree, 'Finish');

    expect(timerStorage.clearTimerState).toHaveBeenCalled();
    expect(navigation.navigate).toHaveBeenCalledWith('SaveMow', {
      draft: { startedAt: T0, endedAt: T0 + 1800_000, durationSeconds: 1800 },
    });
  });

  it('Finish while paused builds from closed segments (no double-close)', async () => {
    const tree = await renderTimer();
    press(tree, 'Start');
    NOW = T0 + 300_000; // 5 min active
    press(tree, 'Pause');
    NOW = T0 + 999_000; // finalize much later, still paused
    press(tree, 'Finish');

    // endedAt is the pause instant, not the finalize `now`; duration = active 5m.
    expect(navigation.navigate).toHaveBeenCalledWith('SaveMow', {
      draft: { startedAt: T0, endedAt: T0 + 300_000, durationSeconds: 300 },
    });
  });
});

describe('MowTimerScreen - as the Mow tab', () => {
  it('reads 00:00 when idle and offers only Start (the idle Stats link is gone)', async () => {
    const tree = await renderTimer(); // idle by default
    expect(labelText(tree)).toContain('00:00');
    expect(labelText(tree)).not.toContain('00:00:00');
    expect(has(tree, 'Start')).toBe(true);
    expect(has(tree, 'Statistics')).toBe(false);
    expect(labelText(tree)).not.toContain('Stats');
  });

  it('switches to H:MM:SS once the mow passes one hour', async () => {
    const tree = await renderTimer();
    press(tree, 'Start');
    NOW = T0 + 3_738_000; // 1h 2m 18s
    press(tree, 'Pause');
    expect(labelText(tree)).toContain('1:02:18');
  });

  it('returns to Ready when the mow is finished elsewhere (the banner) while this tab stays mounted', async () => {
    const tree = await renderTimer();
    press(tree, 'Start');
    expect(has(tree, 'Pause')).toBe(true);

    // The banner's Finish clears the shared store from another tab.
    act(() => publishTimerCleared());

    expect(has(tree, 'Start')).toBe(true);
    expect(has(tree, 'Pause')).toBe(false);
    expect(texts(tree)).toContain('READY TO MOW');
    expect(labelText(tree)).toContain('00:00');
  });

  it('Finish resets this screen to Ready (it stays mounted under Save mow)', async () => {
    const tree = await renderTimer();
    press(tree, 'Start');
    NOW = T0 + 60_000;
    press(tree, 'Pause');
    press(tree, 'Finish');
    expect(has(tree, 'Start')).toBe(true);
    expect(has(tree, 'Finish')).toBe(false);
  });
});

describe('MowTimerScreen - record states (copy and controls)', () => {
  const HINT = 'Keep your phone or watch on you so we can count steps.';

  it('Ready: status with no pip, one 112pt primary Start, and the hint', async () => {
    const tree = await renderTimer();

    expect(texts(tree)).toContain('READY TO MOW');
    expect(pip(tree)).toBeUndefined();
    expect(texts(tree)).toContain(HINT);
    expect(circleStyle(tree, 'Start')).toMatchObject({
      width: 112,
      height: 112,
      borderRadius: 56,
      backgroundColor: colors.primary,
    });
    expect(circleLabelStyle(tree, 'Start')).toMatchObject({
      color: colors.textOnColor,
      fontSize: 17,
      fontWeight: '600',
    });
    for (const other of ['Pause', 'Resume', 'Finish']) expect(has(tree, other)).toBe(false);
  });

  it('Mowing: primary pip, Started <local time>, one 112pt ink Pause, no hint', async () => {
    const tree = await renderTimer();
    // Local-time start so the expected clock string holds in any timezone.
    NOW = new Date(2026, 10, 28, 9, 14, 30).getTime();
    press(tree, 'Start');

    expect(texts(tree)).toContain('MOWING');
    expect(StyleSheet.flatten(pip(tree).props.style)).toMatchObject({
      width: 8,
      height: 8,
      backgroundColor: colors.primary,
    });
    expect(texts(tree)).toContain('Started 9:14 AM');
    expect(circleStyle(tree, 'Pause')).toMatchObject({
      width: 112,
      height: 112,
      backgroundColor: colors.ink,
    });
    expect(texts(tree)).not.toContain(HINT);
    for (const other of ['Start', 'Resume', 'Finish']) expect(has(tree, other)).toBe(false);
  });

  it('Paused: muted pip, Time is not counting, outline Resume and primary Finish at 100pt', async () => {
    const tree = await renderTimer();
    press(tree, 'Start');
    NOW = T0 + 120_000;
    press(tree, 'Pause');

    expect(texts(tree)).toContain('PAUSED');
    expect(StyleSheet.flatten(pip(tree).props.style).backgroundColor).toBe(colors.textMuted);
    expect(texts(tree)).toContain('Time is not counting');
    expect(circleStyle(tree, 'Resume')).toMatchObject({
      width: 100,
      height: 100,
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.outline,
    });
    expect(circleLabelStyle(tree, 'Resume').color).toBe(colors.ink);
    expect(circleStyle(tree, 'Finish')).toMatchObject({
      width: 100,
      height: 100,
      backgroundColor: colors.primary,
    });
    for (const other of ['Start', 'Pause']) expect(has(tree, other)).toBe(false);
  });

  it('a resumed mow still reads the ORIGINAL start time', async () => {
    const tree = await renderTimer();
    NOW = new Date(2026, 10, 28, 9, 14).getTime();
    press(tree, 'Start');
    NOW = new Date(2026, 10, 28, 9, 30).getTime();
    press(tree, 'Pause');
    NOW = new Date(2026, 10, 28, 10, 5).getTime();
    press(tree, 'Resume');
    expect(texts(tree)).toContain('Started 9:14 AM');
  });

  it('the readout is 88 bold ink with tabular numbers, one line, shrinking to fit', async () => {
    const tree = await renderTimer();
    const time = tree.root.findAll(
      (n) => (n.type as unknown) === 'Text' && n.props.children === '00:00',
    )[0];
    expect(StyleSheet.flatten(time.props.style)).toMatchObject({
      fontSize: 88,
      fontWeight: '700',
      color: colors.ink,
      fontVariant: ['tabular-nums'],
    });
    expect(time.props.numberOfLines).toBe(1);
    expect(time.props.adjustsFontSizeToFit).toBe(true);
  });

  it('pads the top inset (no header) and clears the floating tab bar', async () => {
    const tree = await renderTimer();
    const root = tree.root.findAll((n) => typeof n.type === 'string')[0];
    expect(StyleSheet.flatten(root.props.style)).toMatchObject({
      paddingTop: 47,
      paddingBottom: 110,
    });
  });
});

describe('MowTimerScreen - Ready sub line (last mow)', () => {
  const DAY = 86_400_000;
  const lastMowLine = (tree: ReactTestRenderer) =>
    texts(tree).filter((t) => t.startsWith('Last mow'));

  it('reads the newest mow with the same relative wording as Profile', async () => {
    mowRepository.listMows.mockResolvedValue([
      { id: 'new', startedAt: T0 - 5 * DAY },
      { id: 'old', startedAt: T0 - 40 * DAY },
    ]);
    expect(lastMowLine(await renderTimer())).toEqual(['Last mow 5 days ago']);

    __resetInProgressTimerStoreForTests();
    mowRepository.listMows.mockResolvedValue([{ id: 'm', startedAt: T0 - 60_000 }]);
    expect(lastMowLine(await renderTimer())).toEqual(['Last mow today']);

    __resetInProgressTimerStoreForTests();
    mowRepository.listMows.mockResolvedValue([{ id: 'm', startedAt: T0 - DAY }]);
    expect(lastMowLine(await renderTimer())).toEqual(['Last mow yesterday']);
  });

  it('skips a newer leaf cleanup: the line is about the last MOW', async () => {
    mowRepository.listMows.mockResolvedValue([
      { id: 'leaf', startedAt: T0 - DAY, job: 'leaf_cleanup' },
      { id: 'mow', startedAt: T0 - 5 * DAY },
    ]);
    expect(lastMowLine(await renderTimer())).toEqual(['Last mow 5 days ago']);

    __resetInProgressTimerStoreForTests();
    mowRepository.listMows.mockResolvedValue([
      { id: 'leaf', startedAt: T0 - DAY, job: 'leaf_cleanup' },
    ]);
    expect(lastMowLine(await renderTimer())).toEqual([]);
  });

  it('is omitted when there are no mows', async () => {
    const tree = await renderTimer(); // listMows resolves []
    expect(lastMowLine(tree)).toEqual([]);
    expect(has(tree, 'Start')).toBe(true);
  });

  it('is omitted on a failed read, dev-logs it, and never blocks starting a mow', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mowRepository.listMows.mockRejectedValue(new Error('disk'));
    const tree = await renderTimer();

    expect(lastMowLine(tree)).toEqual([]);
    expect(texts(tree)).toContain('READY TO MOW');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('could not read the last mow'));

    press(tree, 'Start');
    expect(timerStorage.saveTimerState).toHaveBeenCalledWith({ segments: [], runningSince: T0 });
    expect(has(tree, 'Pause')).toBe(true);
  });

  it('gives way to the live sub line once a mow starts', async () => {
    mowRepository.listMows.mockResolvedValue([{ id: 'm', startedAt: T0 - 5 * DAY }]);
    const tree = await renderTimer();
    press(tree, 'Start');
    expect(lastMowLine(tree)).toEqual([]);
  });
});

describe('MowTimerScreen - cosmetic tick', () => {
  // Count the screen's own 1s intervals (the scheduler also uses timers).
  const tickStarts = (spy: jest.SpyInstance) =>
    spy.mock.calls.filter((c) => c[1] === 1000).length;

  it('ticks once a second only while running AND focused', async () => {
    const setSpy = jest.spyOn(globalThis, 'setInterval');
    const clearSpy = jest.spyOn(globalThis, 'clearInterval');
    const tree = await renderTimer();
    expect(tickStarts(setSpy)).toBe(0); // idle: no interval
    press(tree, 'Start');
    expect(tickStarts(setSpy)).toBe(1);
    press(tree, 'Pause');
    expect(clearSpy).toHaveBeenCalledTimes(1); // paused display is frozen
    expect(tickStarts(setSpy)).toBe(1);
  });

  it('a hidden Mow tab does not re-render every second, yet shows the true time on refocus', async () => {
    const setSpy = jest.spyOn(globalThis, 'setInterval');
    mockFocused = false;
    const tree = await renderTimer();
    press(tree, 'Start'); // running, but the tab is not focused
    expect(tickStarts(setSpy)).toBe(0); // no interval

    // 90s pass with no tick at all; elapsed is timestamp-derived, so a
    // refocus render shows it without having counted anything.
    NOW = T0 + 90_000;
    mockFocused = true;
    await act(async () => {
      tree.update(<MowTimerScreen navigation={navigation as never} route={{} as never} />);
    });
    expect(labelText(tree)).toContain('01:30');
    expect(tickStarts(setSpy)).toBe(1); // ticking again
  });
});

describe('MowTimerScreen - onboarding alert', () => {
  it('says Welcome to Klippa and points to the Lawn tab; Draw my lawn opens LawnDraw create', async () => {
    prompts.shouldShowOnboarding.mockReturnValue(true);
    prompts.isOnboardingDismissed.mockResolvedValue(false);
    await renderTimer();

    const [title, body, buttons] = (Alert.alert as jest.Mock).mock.calls[0];
    expect(title).toBe('Welcome to Klippa');
    expect(body).toBe(
      'Trace your lawn to unlock area and efficiency stats. You can always do this later from the Lawn tab.',
    );
    buttons.find((b: { text: string }) => b.text === 'Draw my lawn').onPress();
    expect(prompts.dismissOnboarding).toHaveBeenCalled();
    expect(navigation.navigate).toHaveBeenCalledWith('LawnDraw', {
      propertyId: 'prop-1',
      mode: 'create',
    });

    prompts.shouldShowOnboarding.mockReturnValue(false);
    prompts.isOnboardingDismissed.mockResolvedValue(true);
  });
});

describe('MowTimerScreen — first-mow sheet', () => {
  const sheetVisible = (tree: ReactTestRenderer): boolean =>
    tree.root.findByType(Modal).props.visible;

  it('shows the coaching sheet on the first Start, and persists so it never returns', async () => {
    prompts.isFirstMowSheetDismissed.mockResolvedValue(false);
    prompts.shouldShowFirstMowSheet.mockReturnValue(true);

    const tree = await renderTimer();
    expect(sheetVisible(tree)).toBe(false); // not before Start

    press(tree, 'Start');
    expect(sheetVisible(tree)).toBe(true);
    expect(prompts.dismissFirstMowSheet).toHaveBeenCalled(); // persisted
  });

  it('does not show when the gate says no (dismissed, or onboarding active)', async () => {
    prompts.isFirstMowSheetDismissed.mockResolvedValue(true);
    prompts.shouldShowFirstMowSheet.mockReturnValue(false);
    const tree = await renderTimer();
    press(tree, 'Start');
    expect(sheetVisible(tree)).toBe(false);
    expect(prompts.dismissFirstMowSheet).not.toHaveBeenCalled();
  });
});

describe('MowTimerScreen — restore', () => {
  it('restores a PAUSED timer frozen (survives app kill)', async () => {
    const paused: TimerState = {
      segments: [{ startedAt: T0, endedAt: T0 + 300_000 }],
      runningSince: null,
    };
    timerStorage.loadTimerState.mockResolvedValue(paused);
    NOW = T0 + 999_000; // long after the kill

    const tree = await renderTimer();

    expect(texts(tree)).toContain('PAUSED');
    expect(has(tree, 'Resume')).toBe(true);
    expect(labelText(tree)).toContain('05:00'); // frozen 5:00, independent of now
  });
});

describe('MowTimerScreen - Before you mow card (D-113)', () => {
  const card = (tree: ReactTestRenderer) => texts(tree).includes('BEFORE YOU MOW');
  const alertButtons = () =>
    ((Alert.alert as jest.Mock).mock.calls.at(-1)?.[2] ?? []) as {
      text: string;
      onPress?: () => void;
    }[];
  async function takePhoto(tree: ReactTestRenderer, picked: string) {
    mockTakeLawnPhoto.mockResolvedValueOnce(picked);
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Take a before photo' }).props.onPress();
    });
  }

  it('shows in Mowing and Paused, never in Ready', async () => {
    const tree = await renderTimer();
    expect(card(tree)).toBe(false);
    press(tree, 'Start');
    expect(card(tree)).toBe(true);
    NOW = T0 + 60_000;
    press(tree, 'Pause');
    expect(card(tree)).toBe(true);
    press(tree, 'Finish');
    expect(card(tree)).toBe(false);
  });

  it('seeds the height of cut from the last mow at Start', async () => {
    mowRepository.listMows.mockResolvedValue([
      { id: 'm1', startedAt: T0 - 86_400_000, endedAt: T0, durationSeconds: 1, hocInches: 3.5 },
    ]);
    const tree = await renderTimer();
    press(tree, 'Start');
    expect(timerStorage.saveTimerState).toHaveBeenCalledWith({
      segments: [],
      runningSince: T0,
      hocInches: 3.5,
    });
    expect(tree.root.findByType(HocField).props.value).toBe(3.5);
  });

  it('Skip hides it for the rest of the mow, through Pause and Resume', async () => {
    const tree = await renderTimer();
    press(tree, 'Start');
    press(tree, 'Skip');
    expect(card(tree)).toBe(false);
    expect(timerStorage.saveTimerState).toHaveBeenLastCalledWith(
      expect.objectContaining({ beforeSkipped: true }),
    );
    NOW = T0 + 60_000;
    press(tree, 'Pause');
    press(tree, 'Resume');
    expect(card(tree)).toBe(false);
  });

  it('Skip survives a relaunch', async () => {
    timerStorage.loadTimerState.mockResolvedValue({
      segments: [],
      runningSince: T0,
      beforeSkipped: true,
    });
    const tree = await renderTimer();
    expect(has(tree, 'Pause')).toBe(true);
    expect(card(tree)).toBe(false);
  });

  it('stages the camera photo and carries it and the height of cut to Save mow', async () => {
    const tree = await renderTimer();
    press(tree, 'Start');
    await takePhoto(tree, 'file:///tmp/cam.jpg');
    expect(mockTakeLawnPhoto).toHaveBeenCalledWith('before');
    expect(mowRepository.stageBeforePhoto).toHaveBeenCalledWith('file:///tmp/cam.jpg');
    expect(has(tree, 'Before photo')).toBe(true);
    act(() => tree.root.findByType(HocField).props.onChange(3));
    NOW = T0 + 1_800_000;
    press(tree, 'Pause');
    press(tree, 'Finish');
    expect(navigation.navigate).toHaveBeenCalledWith('SaveMow', {
      draft: expect.objectContaining({
        beforePhotoUri: 'file:///app/mow-photos/cam.jpg',
        hocInches: 3,
      }),
    });
  });

  it('a cancelled camera stages nothing', async () => {
    const tree = await renderTimer();
    press(tree, 'Start');
    await takePhoto(tree, undefined as never);
    expect(mowRepository.stageBeforePhoto).not.toHaveBeenCalled();
    expect(has(tree, 'Take a before photo')).toBe(true);
  });

  it('a failed stage shows Could not save photo and leaves the timer running', async () => {
    mowRepository.stageBeforePhoto.mockRejectedValueOnce(new Error('disk'));
    const tree = await renderTimer();
    press(tree, 'Start');
    await takePhoto(tree, 'file:///tmp/cam.jpg');
    expect(Alert.alert).toHaveBeenCalledWith('Could not save photo', 'Please try again.');
    expect(has(tree, 'Take a before photo')).toBe(true);
    expect(has(tree, 'Pause')).toBe(true);
  });

  it('Retake replaces the photo and deletes the old staged file', async () => {
    const tree = await renderTimer();
    press(tree, 'Start');
    await takePhoto(tree, 'file:///tmp/one.jpg');
    press(tree, 'Before photo');
    expect((Alert.alert as jest.Mock).mock.calls.at(-1)?.[0]).toBe('Before photo');
    expect(alertButtons().map((b) => b.text)).toEqual(['Retake', 'Remove', 'Cancel']);
    mockTakeLawnPhoto.mockResolvedValueOnce('file:///tmp/two.jpg');
    await act(async () => {
      alertButtons().find((b) => b.text === 'Retake')!.onPress!();
    });
    expect(timerStorage.saveTimerState).toHaveBeenLastCalledWith(
      expect.objectContaining({ beforePhotoUri: 'file:///app/mow-photos/two.jpg' }),
    );
    expect(mowRepository.releaseStagedPhoto).toHaveBeenCalledWith('file:///app/mow-photos/one.jpg');
  });

  it('Remove clears the photo and deletes the staged file', async () => {
    const tree = await renderTimer();
    press(tree, 'Start');
    await takePhoto(tree, 'file:///tmp/one.jpg');
    press(tree, 'Before photo');
    await act(async () => {
      alertButtons().find((b) => b.text === 'Remove')!.onPress!();
    });
    expect(has(tree, 'Take a before photo')).toBe(true);
    expect(timerStorage.saveTimerState).toHaveBeenLastCalledWith({
      segments: [],
      runningSince: T0,
      checklist: [],
    });
    expect(mowRepository.releaseStagedPhoto).toHaveBeenCalledWith('file:///app/mow-photos/one.jpg');
  });

  it('a photo staged after the mow was finished elsewhere is deleted, not applied', async () => {
    const tree = await renderTimer();
    press(tree, 'Start');
    let resolvePick!: (uri: string) => void;
    mockTakeLawnPhoto.mockReturnValueOnce(new Promise((r) => (resolvePick = r)));
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Take a before photo' }).props.onPress();
    });
    act(() => publishTimerCleared()); // the banner's Finish while the camera is open
    await act(async () => resolvePick('file:///tmp/late.jpg'));
    expect(mowRepository.releaseStagedPhoto).toHaveBeenCalledWith('file:///app/mow-photos/late.jpg');
    expect(timerStorage.saveTimerState).not.toHaveBeenCalledWith(
      expect.objectContaining({ beforePhotoUri: expect.anything() }),
    );
  });

  it('a height of cut cleared on the card reaches Save mow as cleared (null)', async () => {
    mowRepository.listMows.mockResolvedValue([
      { id: 'm1', startedAt: T0 - 86_400_000, endedAt: T0, durationSeconds: 1, hocInches: 3.5 },
    ]);
    const tree = await renderTimer();
    press(tree, 'Start');
    act(() => tree.root.findByType(HocField).props.onChange(undefined));
    expect(tree.root.findByType(HocField).props.value).toBeUndefined();
    NOW = T0 + 1_800_000;
    press(tree, 'Pause');
    press(tree, 'Finish');
    expect(navigation.navigate).toHaveBeenCalledWith('SaveMow', {
      draft: expect.objectContaining({ hocInches: null }),
    });
  });

  it('a Start before the last mows load gets the height of cut once they arrive', async () => {
    let resolveMows!: (mows: unknown[]) => void;
    mowRepository.listMows.mockReturnValue(new Promise((r) => (resolveMows = r)));
    const tree = await renderTimer();
    press(tree, 'Start');
    expect(tree.root.findByType(HocField).props.value).toBeUndefined();
    await act(async () =>
      resolveMows([
        { id: 'm1', startedAt: T0 - 86_400_000, endedAt: T0, durationSeconds: 1, hocInches: 2.75 },
      ]),
    );
    expect(tree.root.findByType(HocField).props.value).toBe(2.75);
  });
});

describe('MowTimerScreen - Smart checklists (D-117)', () => {
  const RAISE = {
    id: 'raise_deck',
    title: 'Raise to 3.5" for this cut',
    reason: 'It has grown a lot since Dec 5. Cutting more than a third stresses the grass.',
    hocTo: 3.5,
  };
  const BLADE = {
    id: 'sharpen_blade',
    title: 'Sharpen the mower blade',
    reason: '21 hours of mowing since you started logging.',
  };
  const HEAT = {
    id: 'heat_hoc',
    title: 'Mow at 3.5" in this heat',
    reason: 'Fescue holds up to heat better when it is left tall.',
    hocTo: 3.5,
  };
  const rows = (tree: ReactTestRenderer) =>
    tree.root.findAll(
      (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'checkbox',
    );
  const lastSaved = () =>
    (timerStorage.saveTimerState as jest.Mock).mock.calls.at(-1)?.[0] as TimerState;
  async function startWith(items: unknown[], hoc = 3) {
    mockLoadChecklist.mockResolvedValueOnce(items);
    mowRepository.listMows.mockResolvedValue([
      { id: 'm1', startedAt: T0 - 86_400_000, endedAt: T0, durationSeconds: 1, hocInches: hoc },
    ]);
    const tree = await renderTimer();
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Start' }).props.onPress();
    });
    await act(async () => {});
    return tree;
  }
  function toggle(tree: ReactTestRenderer, title: string) {
    act(() => {
      tree.root.findByProps({ accessibilityLabel: title, accessibilityRole: 'checkbox' }).props.onPress();
    });
  }

  it('computes once at Start with the seeded height of cut and the phone cap, and keeps it', async () => {
    const tree = await startWith([RAISE, BLADE]);
    expect(mockLoadChecklist).toHaveBeenCalledTimes(1);
    expect(mockLoadChecklist).toHaveBeenCalledWith(
      expect.objectContaining({ hocInches: 3, max: 3, now: T0 }),
    );
    expect(rows(tree).map((r) => r.props.accessibilityLabel)).toEqual([RAISE.title, BLADE.title]);
    expect(lastSaved().checklist).toEqual([
      { ...RAISE, checked: false },
      { ...BLADE, checked: false },
    ]);
    NOW = T0 + 60_000;
    press(tree, 'Pause');
    press(tree, 'Resume');
    await act(async () => {});
    expect(mockLoadChecklist).toHaveBeenCalledTimes(1);
  });

  it('no items: no section at all', async () => {
    const tree = await startWith([]);
    expect(rows(tree)).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'before-checklist' })).toHaveLength(0);
    expect(lastSaved().checklist).toEqual([]);
  });

  it('a restored list shows as stored, with no recompute', async () => {
    timerStorage.loadTimerState.mockResolvedValue({
      segments: [],
      runningSince: T0,
      hocInches: 3,
      checklist: [{ ...BLADE, checked: true }],
    });
    const tree = await renderTimer();
    await act(async () => {});
    expect(mockLoadChecklist).not.toHaveBeenCalled();
    expect(rows(tree)[0].props.accessibilityState).toEqual({ checked: true });
  });

  it('checking raise_deck sets the height of cut; unchecking puts it back', async () => {
    const tree = await startWith([RAISE]);
    toggle(tree, RAISE.title);
    expect(tree.root.findByType(HocField).props.value).toBe(3.5);
    expect(lastSaved().checklist?.[0]).toEqual({ ...RAISE, checked: true, hocFrom: 3 });
    toggle(tree, RAISE.title);
    expect(tree.root.findByType(HocField).props.value).toBe(3);
    expect(lastSaved().checklist?.[0]).toEqual({ ...RAISE, checked: false });
  });

  it('an item without a height only flips', async () => {
    const tree = await startWith([BLADE]);
    toggle(tree, BLADE.title);
    expect(rows(tree)[0].props.accessibilityState).toEqual({ checked: true });
    expect(tree.root.findByType(HocField).props.value).toBe(3);
  });

  it('an unchecked heat item drops once the deck is raised to 3.5 by hand', async () => {
    const tree = await startWith([HEAT, BLADE]);
    act(() => tree.root.findByType(HocField).props.onChange(3.25));
    expect(rows(tree)).toHaveLength(2);
    act(() => tree.root.findByType(HocField).props.onChange(3.5));
    expect(rows(tree).map((r) => r.props.accessibilityLabel)).toEqual([BLADE.title]);
  });

  it('a checked heat item stays when the height reaches 3.5', async () => {
    const tree = await startWith([HEAT]);
    toggle(tree, HEAT.title);
    act(() => tree.root.findByType(HocField).props.onChange(3.75));
    expect(rows(tree)).toHaveLength(1);
  });

  it('Finish carries only the checked ids to Save mow', async () => {
    const tree = await startWith([RAISE, BLADE]);
    toggle(tree, BLADE.title);
    NOW = T0 + 1_800_000;
    press(tree, 'Pause');
    press(tree, 'Finish');
    const draft = (navigation.navigate as jest.Mock).mock.calls.at(-1)[1].draft;
    expect(draft.checks).toEqual(['sharpen_blade']);
  });

  it('nothing checked: the draft has no checks', async () => {
    const tree = await startWith([BLADE]);
    NOW = T0 + 1_800_000;
    press(tree, 'Pause');
    press(tree, 'Finish');
    const draft = (navigation.navigate as jest.Mock).mock.calls.at(-1)[1].draft;
    expect(draft).not.toHaveProperty('checks');
  });

  it('Skip stores nothing, checked items included', async () => {
    const tree = await startWith([BLADE]);
    toggle(tree, BLADE.title);
    press(tree, 'Skip');
    expect(lastSaved()).toEqual(expect.objectContaining({ beforeSkipped: true, checklist: [] }));
    NOW = T0 + 1_800_000;
    press(tree, 'Pause');
    press(tree, 'Finish');
    const draft = (navigation.navigate as jest.Mock).mock.calls.at(-1)[1].draft;
    expect(draft).not.toHaveProperty('checks');
  });

  it('a list that arrives after Finish is not added to the next mow', async () => {
    let resolve!: (items: unknown[]) => void;
    mockLoadChecklist.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    const tree = await renderTimer();
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Start' }).props.onPress();
    });
    NOW = T0 + 60_000;
    press(tree, 'Pause');
    press(tree, 'Finish');
    await act(async () => resolve([BLADE]));
    expect(rows(tree)).toHaveLength(0);
  });

  it('checking and unchecking heat_hoc sets 3.5 and restores the earlier height', async () => {
    const tree = await startWith([HEAT], 2.75);
    toggle(tree, HEAT.title);
    expect(tree.root.findByType(HocField).props.value).toBe(3.5);
    toggle(tree, HEAT.title);
    expect(tree.root.findByType(HocField).props.value).toBe(2.75);
  });

  it('checking never lowers a height already set above the one the item names', async () => {
    const tree = await startWith([RAISE]);
    act(() => tree.root.findByType(HocField).props.onChange(4));
    toggle(tree, RAISE.title);
    expect(tree.root.findByType(HocField).props.value).toBe(4);
    expect(lastSaved().checklist?.[0]).toEqual({ ...RAISE, checked: true });
    toggle(tree, RAISE.title);
    expect(tree.root.findByType(HocField).props.value).toBe(4);
  });

  it('Skip puts back a height a checked item set', async () => {
    const tree = await startWith([RAISE]);
    toggle(tree, RAISE.title);
    press(tree, 'Skip');
    expect(lastSaved()).toEqual(expect.objectContaining({ hocInches: 3, checklist: [] }));
  });

  it('a checked heat item is unchecked when the deck is lowered below 3.5 by hand', async () => {
    const tree = await startWith([HEAT]);
    toggle(tree, HEAT.title);
    act(() => tree.root.findByType(HocField).props.onChange(3.25));
    expect(rows(tree)[0].props.accessibilityState).toEqual({ checked: false });
    expect(lastSaved().checklist?.[0]).toEqual({ ...HEAT, checked: false });
  });

  it('a mow started while the last list was loading gets its own list', async () => {
    let resolveFirst!: (items: unknown[]) => void;
    mockLoadChecklist.mockReturnValueOnce(new Promise((r) => (resolveFirst = r)));
    mockLoadChecklist.mockResolvedValueOnce([BLADE]);
    const tree = await renderTimer();
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Start' }).props.onPress();
    });
    NOW = T0 + 60_000;
    press(tree, 'Pause');
    press(tree, 'Finish');
    NOW = T0 + 120_000;
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Start' }).props.onPress();
    });
    await act(async () => resolveFirst([RAISE]));
    await act(async () => {});
    expect(mockLoadChecklist).toHaveBeenCalledTimes(2);
    expect(rows(tree).map((r) => r.props.accessibilityLabel)).toEqual([BLADE.title]);
  });
});

