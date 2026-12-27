import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  createNavigationContainerRef,
  NavigationContainer,
  type NavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { pause, start } from './mowSegments';
import { saveTimerState } from './timerStorage';
import {
  __resetInProgressTimerStoreForTests,
  useInProgressTimer,
} from './useInProgressTimer';
import { initialNavigationState } from '../navigation/initialState';

/**
 * Cold-launch routing, end-to-end through the REAL store + REAL timerStorage
 * against the in-memory AsyncStorage. This is the automated stand-in for the
 * on-device smoke step (start -> pause -> kill -> relaunch -> timer): the gate
 * is exercised here because a device relaunch cannot be driven headlessly. It
 * reproduces the App gate exactly: render nothing routable until the timer
 * load resolves (no Home flash), then seed the navigator with the REAL
 * initialNavigationState so a mow in progress opens on the Mow tab, with the
 * other tabs one tap away.
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
import AsyncStorage from '@react-native-async-storage/async-storage';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const T0 = 1_700_000_000_000;
type GateParams = { Tabs: undefined };
type GateTabs = { Home: undefined; Profile: undefined; Mow: undefined; Log: undefined; Lawn: undefined };
const Stack = createNativeStackNavigator<GateParams>();
const Tab = createBottomTabNavigator<GateTabs>();
const makeRef = () => createNavigationContainerRef<GateParams>();

// Stub tab screens in the real order, so the test needs no Mapbox/native deps.
function StubTabs() {
  return (
    <Tab.Navigator tabBar={() => null} screenOptions={{ headerShown: false }}>
      <Tab.Screen name="Home">{() => <Text>HOME_SCREEN</Text>}</Tab.Screen>
      <Tab.Screen name="Profile">{() => <Text>PROFILE_SCREEN</Text>}</Tab.Screen>
      <Tab.Screen name="Mow">{() => <Text>MOW_SCREEN</Text>}</Tab.Screen>
      <Tab.Screen name="Log">{() => <Text>LOG_SCREEN</Text>}</Tab.Screen>
      <Tab.Screen name="Lawn">{() => <Text>LAWN_SCREEN</Text>}</Tab.Screen>
    </Tab.Navigator>
  );
}

// Mirrors App.tsx's gate.
function AppGate({ navRef }: { navRef: NavigationContainerRef<GateParams> }) {
  const timer = useInProgressTimer();
  if (!timer.loaded) return <Text>LOADING</Text>;
  return (
    <SafeAreaProvider initialMetrics={METRICS}>
      <NavigationContainer
        ref={navRef as never}
        initialState={initialNavigationState(timer.state)}
      >
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Tabs" component={StubTabs} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

beforeEach(async () => {
  await AsyncStorage.clear();
  __resetInProgressTimerStoreForTests();
});

it('cold launch with a persisted PAUSED mow opens on the Mow tab (no Home flash)', async () => {
  // start -> pause -> (kill): the persisted state a relaunch would find.
  await saveTimerState(pause(start(T0), T0 + 300_000));

  const navRef = makeRef();
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<AppGate navRef={navRef} />);
  });
  // Before the load resolves the gate shows LOADING, never a routable screen.
  expect(JSON.stringify(tree.toJSON())).toContain('LOADING');

  await act(async () => {}); // resolve hydrate + mount navigator

  expect(navRef.getCurrentRoute()?.name).toBe('Mow'); // focused screen is the Mow tab
  expect(JSON.stringify(tree.toJSON())).toContain('MOW_SCREEN');
  expect(JSON.stringify(tree.toJSON())).not.toContain('HOME_SCREEN'); // Home never mounted

  // The tab router filled in all five tabs around the seeded one, in order.
  const tabs = navRef.getRootState().routes[0].state;
  expect(tabs?.routes.map((r) => r.name)).toEqual(['Home', 'Profile', 'Mow', 'Log', 'Lawn']);
  expect(tabs?.index).toBe(2);
});

it('cold launch with a RUNNING mow also opens on the Mow tab', async () => {
  await saveTimerState(start(T0));
  const navRef = makeRef();
  act(() => {
    create(<AppGate navRef={navRef} />);
  });
  await act(async () => {});
  expect(navRef.getCurrentRoute()?.name).toBe('Mow');
});

it('cold launch with no in-progress mow lands on the Home tab', async () => {
  const navRef = makeRef();
  act(() => {
    create(<AppGate navRef={navRef} />);
  });
  await act(async () => {});
  expect(navRef.getCurrentRoute()?.name).toBe('Home');
});

it('initialNavigationState: idle is the default state; in progress seeds Tabs > Mow', () => {
  expect(initialNavigationState({ segments: [], runningSince: null })).toBeUndefined();
  const seeded = { index: 0, routes: [{ name: 'Tabs', state: { index: 0, routes: [{ name: 'Mow' }] } }] };
  expect(initialNavigationState(start(T0))).toEqual(seeded);
  expect(initialNavigationState(pause(start(T0), T0 + 1000))).toEqual(seeded);
});

it('initialNavigationState: a new install opens FirstRun over the tabs; a running mow wins', () => {
  const idle = { segments: [], runningSince: null };
  expect(initialNavigationState(idle, true)).toEqual({
    index: 1,
    routes: [{ name: 'Tabs' }, { name: 'FirstRun' }],
  });
  expect(initialNavigationState(idle, false)).toBeUndefined();
  expect(initialNavigationState(start(T0), true)?.routes).toHaveLength(1);
});

it('resolves to the Home tab and dev-logs when the timer load rejects (never stuck on LOADING)', async () => {
  // loadTimerState is built never to throw; if it ever did, the gate must still
  // resolve rather than hang on the pre-navigator loading screen.
  const timerStorage = require('./timerStorage');
  const loadSpy = jest
    .spyOn(timerStorage, 'loadTimerState')
    .mockRejectedValue(new Error('boom'));
  const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

  const navRef = makeRef();
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<AppGate navRef={navRef} />);
  });
  expect(JSON.stringify(tree.toJSON())).toContain('LOADING');

  await act(async () => {});
  await act(async () => {}); // flush the rejection + catch + emit

  expect(JSON.stringify(tree.toJSON())).not.toContain('LOADING');
  expect(navRef.getCurrentRoute()?.name).toBe('Home');
  expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('[timer]'));

  loadSpy.mockRestore();
  warnSpy.mockRestore();
});
