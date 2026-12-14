import { StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { IDLE_TIMER, pause, start, type TimerState } from './mowSegments';
import MowInProgressBanner, { focusedTabName } from './MowInProgressBanner';
import { colors } from '../theme';

const mockNavigate = jest.fn();
// Root-stack state the banner reads to suppress itself under a pushed screen.
type MockRoute = {
  name: string;
  params?: { screen?: string };
  state?: { index?: number; routes: { name: string }[] };
};
let mockNavState: { index: number; routes: MockRoute[] } = {
  index: 0,
  routes: [{ name: 'Tabs' }],
};
const TAB_NAMES = ['Home', 'Profile', 'Mow', 'Log', 'Lawn'];
/** Root state with the tabs on top and `tab` focused. */
function onTab(tab: string): typeof mockNavState {
  return {
    index: 0,
    routes: [
      {
        name: 'Tabs',
        state: { index: TAB_NAMES.indexOf(tab), routes: TAB_NAMES.map((name) => ({ name })) },
      },
    ],
  };
}
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  useNavigationState: (selector: (s: typeof mockNavState) => unknown) =>
    selector(mockNavState),
}));
jest.mock('./timerStorage', () => ({ clearTimerState: jest.fn(async () => undefined) }));
jest.mock('./useInProgressTimer', () => ({
  useInProgressTimer: jest.fn(),
  publishTimerCleared: jest.fn(),
}));

import { clearTimerState } from './timerStorage';
import { publishTimerCleared, useInProgressTimer } from './useInProgressTimer';

const useTimer = useInProgressTimer as jest.Mock;
const T0 = 1_700_000_000_000;
let NOW = T0;

function render(): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<MowInProgressBanner />);
  });
  return tree;
}
const json = (t: ReactTestRenderer) => JSON.stringify(t.toJSON());
function press(t: ReactTestRenderer, label: string): void {
  act(() => {
    t.root.findByProps({ accessibilityLabel: label }).props.onPress();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ doNotFake: ['Date'] });
  jest.spyOn(Date, 'now').mockImplementation(() => NOW);
  NOW = T0;
  mockNavState = { index: 0, routes: [{ name: 'Tabs' }] }; // on the tabs by default
});
afterEach(() => {
  jest.useRealTimers();
});

it('renders nothing until loaded, or when idle', () => {
  useTimer.mockReturnValue({ loaded: false, state: IDLE_TIMER });
  expect(render().toJSON()).toBeNull();

  useTimer.mockReturnValue({ loaded: true, state: IDLE_TIMER });
  expect(render().toJSON()).toBeNull();
});

const flat = (t: ReactTestRenderer, testID: string) =>
  StyleSheet.flatten(
    t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === testID)[0].props.style,
  );

it('shows MOWING, the MM:SS elapsed time, and a greenLight pip while running', () => {
  NOW = T0 + 65_000; // 1m05s of active time
  useTimer.mockReturnValue({ loaded: true, state: start(T0) });
  const t = render();
  expect(json(t)).toContain('MOWING');
  expect(json(t)).toContain('01:05');
  expect(json(t)).not.toContain('00:01:05');
  expect(json(t)).not.toContain('PAUSED');
  expect(flat(t, 'mow-in-progress-pip').backgroundColor).toBe(colors.greenLight);
});

it('shows PAUSED, a frozen elapsed time, and a textMuted pip while paused', () => {
  const paused = pause(start(T0), T0 + 300_000); // 5m active then paused
  NOW = T0 + 999_000; // time moves on; paused elapsed stays frozen
  useTimer.mockReturnValue({ loaded: true, state: paused });
  const t = render();
  expect(json(t)).toContain('PAUSED');
  expect(json(t)).toContain('05:00');
  expect(flat(t, 'mow-in-progress-pip').backgroundColor).toBe(colors.textMuted);
});

it('reads H:MM:SS from one hour, derived from timestamps (not ticks)', () => {
  NOW = T0 + 3_738_000; // 1h 2m 18s later, with no interval ever firing
  useTimer.mockReturnValue({ loaded: true, state: start(T0) });
  expect(json(render())).toContain('1:02:18');
});

it('is an ink capsule (height 52, radius 26, inset 12) floating 10 above the tab bar', () => {
  useTimer.mockReturnValue({ loaded: true, state: start(T0) });
  const style = flat(render(), 'mow-in-progress-banner');
  expect(style).toMatchObject({
    position: 'absolute',
    backgroundColor: colors.ink,
    height: 52,
    borderRadius: 26,
    left: 12,
    right: 12,
    bottom: 16 + 64 + 10, // bar gap + bar height + banner gap, from the physical edge
  });
});

it('the Finish pill is greenLight with ink text', () => {
  useTimer.mockReturnValue({ loaded: true, state: start(T0) });
  const t = render();
  const finish = t.root.findByProps({ accessibilityLabel: 'Finish mow' });
  expect(StyleSheet.flatten(finish.props.style({ pressed: false })).backgroundColor).toBe(
    colors.greenLight,
  );
  const label = t.root.findAll(
    (n) => (n.type as unknown) === 'Text' && n.props.children === 'Finish',
  )[0];
  expect(StyleSheet.flatten(label.props.style).color).toBe(colors.ink);
});

it('Finish finalizes into SaveMow and clears the timer', () => {
  NOW = T0 + 65_000;
  const running: TimerState = start(T0);
  useTimer.mockReturnValue({ loaded: true, state: running });
  const t = render();

  press(t, 'Finish mow');

  expect(clearTimerState).toHaveBeenCalled();
  expect(publishTimerCleared).toHaveBeenCalled();
  expect(mockNavigate).toHaveBeenCalledWith('SaveMow', {
    draft: { startedAt: T0, endedAt: T0 + 65_000, durationSeconds: 65 },
  });
});

it('tapping the bar opens the Mow tab', () => {
  useTimer.mockReturnValue({ loaded: true, state: start(T0) });
  const t = render();
  t.root.findByProps({ testID: 'mow-in-progress-open', accessibilityRole: 'button' }).props.onPress();
  expect(mockNavigate).toHaveBeenCalledWith('Tabs', { screen: 'Mow' });
});

it('is hidden while the Mow tab itself is focused, running or paused', () => {
  mockNavState = onTab('Mow');
  useTimer.mockReturnValue({ loaded: true, state: start(T0) });
  expect(render().toJSON()).toBeNull();
  useTimer.mockReturnValue({ loaded: true, state: pause(start(T0), T0 + 1000) });
  expect(render().toJSON()).toBeNull();
});

it('shows on every other tab', () => {
  useTimer.mockReturnValue({ loaded: true, state: start(T0) });
  for (const tab of ['Home', 'Profile', 'Log', 'Lawn']) {
    mockNavState = onTab(tab);
    expect(json(render())).toContain('MOWING');
  }
});

it('does not tick while hidden on the Mow tab', () => {
  mockNavState = onTab('Mow');
  useTimer.mockReturnValue({ loaded: true, state: start(T0) });
  render();
  expect(jest.getTimerCount()).toBe(0);
});

it('is suppressed while MowDetail is pushed over the tabs', () => {
  mockNavState = { index: 1, routes: [...onTab('Home').routes, { name: 'MowDetail' }] };
  useTimer.mockReturnValue({ loaded: true, state: start(T0) }); // running
  expect(render().toJSON()).toBeNull();
});

it('is suppressed while SaveMow is pushed over the tabs', () => {
  mockNavState = { index: 1, routes: [...onTab('Log').routes, { name: 'SaveMow' }] };
  useTimer.mockReturnValue({ loaded: true, state: pause(start(T0), T0 + 1000) }); // paused
  expect(render().toJSON()).toBeNull();
});

it('after a save stacked a second Tabs route, reads the FOCUSED one, not the buried one', () => {
  // [Tabs(Mow), SaveMow, Tabs(Log)]: the first Tabs is stale. The banner must
  // show (focused tab is Log), not hide because the buried route says Mow.
  mockNavState = {
    index: 2,
    routes: [...onTab('Mow').routes, { name: 'SaveMow' }, { name: 'Tabs', params: { screen: 'Log' } }],
  };
  useTimer.mockReturnValue({ loaded: true, state: start(T0) });
  expect(json(render())).toContain('MOWING');

  // And the mirror image: focused Tabs on Mow hides it whatever is buried.
  mockNavState = {
    index: 2,
    routes: [...onTab('Home').routes, { name: 'SaveMow' }, ...onTab('Mow').routes],
  };
  expect(render().toJSON()).toBeNull();
});

it('VoiceOver reaches both actions: a plain container with two sibling buttons', () => {
  NOW = T0 + 65_000;
  useTimer.mockReturnValue({ loaded: true, state: start(T0) });
  const t = render();
  const container = t.root.findAll(
    (n) => typeof n.type === 'string' && n.props.testID === 'mow-in-progress-banner',
  )[0];
  expect(container.props.accessible).toBeUndefined(); // not one big element
  expect(container.props.accessibilityRole).toBeUndefined();
  expect(container.props.onPress).toBeUndefined();

  const hostButtons = container.findAll(
    (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button',
  );
  expect(hostButtons.map((b) => b.props.accessibilityLabel)).toEqual([
    'Open mow timer. Mowing, 01:05',
    'Finish mow',
  ]);
  // Siblings: Finish is not nested inside the open button.
  expect(
    hostButtons[0].findAll((n) => n.props.accessibilityLabel === 'Finish mow'),
  ).toHaveLength(0);
});

describe('focusedTabName', () => {
  const at = (routes: MockRoute[], index = routes.length - 1) => ({ index, routes });

  it('reads the focused tab from the focused Tabs route nested state', () => {
    expect(focusedTabName(onTab('Log'))).toBe('Log');
    expect(focusedTabName(onTab('Mow'))).toBe('Mow');
  });

  it('reads a partial (cold-start) state whose only route is the Mow tab', () => {
    expect(
      focusedTabName(at([{ name: 'Tabs', state: { index: 0, routes: [{ name: 'Mow' }] } }])),
    ).toBe('Mow');
    expect(focusedTabName(at([{ name: 'Tabs', state: { routes: [{ name: 'Mow' }] } }]))).toBe('Mow');
  });

  it('falls back to a screen param, then to Home, before the tabs report state', () => {
    expect(focusedTabName(at([{ name: 'Tabs', params: { screen: 'Mow' } }]))).toBe('Mow');
    expect(focusedTabName(at([{ name: 'Tabs' }]))).toBe('Home');
  });

  it('uses routes[index], never the first Tabs found', () => {
    const stacked = [
      ...onTab('Mow').routes,
      { name: 'SaveMow' },
      { name: 'Tabs', params: { screen: 'Log' } },
    ];
    expect(focusedTabName(at(stacked))).toBe('Log');
    expect(focusedTabName(at(stacked, 0))).toBe('Mow');
  });

  it('is undefined while a pushed screen is focused', () => {
    expect(focusedTabName(at([...onTab('Mow').routes, { name: 'SaveMow' }]))).toBeUndefined();
    expect(focusedTabName({ index: 0, routes: [] })).toBeUndefined();
  });
});
