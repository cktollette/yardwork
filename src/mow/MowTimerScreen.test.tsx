import { Alert, Modal } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import MowTimerScreen from './MowTimerScreen';
import type { TimerState } from './mowSegments';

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
}));
// The screen is a tab; it only ticks while focused. No navigator here, so the
// focus state is driven directly.
let mockFocused = true;
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockFocused,
}));
jest.mock('./timerStorage', () => ({
  loadTimerState: jest.fn(),
  saveTimerState: jest.fn(),
  clearTimerState: jest.fn(),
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
  it('idle → Start persists a running state and shows Pause + Finish', async () => {
    const tree = await renderTimer();
    expect(has(tree, 'Start')).toBe(true);

    press(tree, 'Start');

    expect(timerStorage.saveTimerState).toHaveBeenCalledWith({ segments: [], runningSince: T0 });
    expect(has(tree, 'Pause')).toBe(true);
    expect(has(tree, 'Finish')).toBe(true);
    expect(has(tree, 'Finalize')).toBe(false); // renamed everywhere
    expect(labelText(tree)).not.toContain('Finalize');
    expect(labelText(tree)).toContain('Mowing');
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
    expect(labelText(tree)).toContain('Paused');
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
    expect(labelText(tree)).toContain('Mowing');
  });

  it('Finish while running hands a draft to Save (active duration) and clears', async () => {
    const tree = await renderTimer();
    press(tree, 'Start');
    NOW = T0 + 1800_000; // 30 min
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
    expect(labelText(tree)).toContain('Ready to mow');
    expect(labelText(tree)).toContain('00:00');
  });

  it('Finish resets this screen to Ready (it stays mounted under Save mow)', async () => {
    const tree = await renderTimer();
    press(tree, 'Start');
    NOW = T0 + 60_000;
    press(tree, 'Finish');
    expect(has(tree, 'Start')).toBe(true);
    expect(has(tree, 'Finish')).toBe(false);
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

    expect(labelText(tree)).toContain('Paused');
    expect(has(tree, 'Resume')).toBe(true);
    expect(labelText(tree)).toContain('05:00'); // frozen 5:00, independent of now
  });
});
