import { NavigationContainer, type InitialState } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AccessibilityInfo, Alert, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import MowTimerScreen from '../mow/MowTimerScreen';
import { start } from '../mow/mowSegments';
import { saveTimerState } from '../mow/timerStorage';
import { __resetInProgressTimerStoreForTests } from '../mow/useInProgressTimer';
import { colors } from '../theme';
import { initialNavigationState } from './initialState';
import RootTabs, { TAB_BAR_CLEARANCE } from './RootTabs';
import { BANNER_CLEARANCE } from './tabBarMetrics';

// The tabs reach the repositories (AsyncStorage) on mount. Use the in-memory
// mock shipped with the package, same as the repository tests.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
import AsyncStorage from '@react-native-async-storage/async-storage';

// Fixed metrics so SafeAreaProvider resolves synchronously (no async measure).
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const Stack = createNativeStackNavigator();

// RootTabs is the root stack's first screen in the real App shell; mirror it,
// with a marker for the SaveMow route the banner's Finish pushes.
function harness(initialState?: InitialState) {
  return (
    <SafeAreaProvider initialMetrics={METRICS}>
      <NavigationContainer initialState={initialState}>
        <Stack.Navigator>
          <Stack.Screen name="Tabs" component={RootTabs} options={{ headerShown: false }} />
          <Stack.Screen name="SaveMow">{() => <Text>SAVE_MOW_SCREEN</Text>}</Stack.Screen>
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

let tree: ReactTestRenderer;
async function renderTabs(initialState?: InitialState): Promise<void> {
  await act(async () => {
    tree = create(harness(initialState));
  });
  await flush();
}
async function flush(): Promise<void> {
  for (let i = 0; i < 4; i++) await act(async () => {});
}

const TAB_NAMES = ['Home', 'Profile', 'Mow', 'Log', 'Lawn'];
/** Host nodes carrying `testID` (the prop also shows on composite wrappers). */
const host = (testID: string) =>
  tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === testID);
const tab = (name: string) =>
  tree.root.findByProps({ testID: `tab-${name}`, accessibilityRole: 'tab' });
const selected = () => TAB_NAMES.filter((n) => tab(n).props.accessibilityState.selected);
const tabStyle = (name: string) => StyleSheet.flatten(host(`tab-${name}`)[0].props.style);
const labelStyle = (name: string) =>
  StyleSheet.flatten(
    tab(name).findAll((n) => (n.type as unknown) === 'Text' && n.props.children === name)[0].props
      .style,
  );
const json = () => JSON.stringify(tree.toJSON());
const bannerShown = () => host('mow-in-progress-banner').length > 0;
async function pressTab(name: string): Promise<void> {
  await act(async () => {
    tab(name).props.onPress();
  });
  await flush();
}
async function pressLabel(label: string): Promise<void> {
  await act(async () => {
    tree.root.findByProps({ accessibilityLabel: label }).props.onPress();
  });
  await flush();
}

beforeEach(async () => {
  await AsyncStorage.clear();
  __resetInProgressTimerStoreForTests();
  // Fake timers so a running timer's cosmetic 1s interval never fires
  // uncontrolled. Date stays real.
  jest.useFakeTimers({ doNotFake: ['Date'] });
  // The Mow tab offers the lawn onboarding alert on first mount (no lawn here).
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  act(() => tree?.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('RootTabs - floating tab bar', () => {
  it('renders five tabs in order: Home, Profile, Mow, Log, Lawn', async () => {
    await renderTabs();
    const tabs = tree.root.findAll(
      (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'tab',
    );
    expect(tabs.map((t) => t.props.testID)).toEqual(TAB_NAMES.map((n) => `tab-${n}`));
    for (const name of TAB_NAMES) {
      expect(
        tab(name).findAll((n) => (n.type as unknown) === 'Text' && n.props.children === name),
      ).toHaveLength(1);
    }
    // The raised center MOW action button is retired; Stats is not a tab.
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Start a mow' })).toHaveLength(0);
    expect(json()).not.toContain('"MOW"');
    expect(json()).not.toContain('Stats');
  });

  it('opens on Home, with no title bar: the wordmark sits in the hero (D-131)', async () => {
    await renderTabs();
    expect(selected()).toEqual(['Home']);
    expect(json()).toContain('Your season'); // Home's Lawn hero (empty storage)
    const wordmark = host('home-wordmark')[0];
    expect(wordmark.props.accessibilityLabel).toBe('Klippa');
    expect(wordmark.props.height).toBe(22);
    expect(wordmark.props.viewBox).toBe('0 0 1080 194');
  });

  it('Profile and Lawn have no navigator header: Profile has none, Lawn draws Header/Large', async () => {
    await renderTabs();
    for (const name of ['Profile', 'Lawn']) await pressTab(name);
    const texts = (value: string) =>
      tree.root.findAll((n) => typeof n.type === 'string' && n.props.children === value);
    // "Profile" is only the tab label: no title bar repeats it.
    expect(texts('Profile')).toHaveLength(1);
    // "Lawn" is the tab label and the screen's own large title.
    const lawn = texts('Lawn');
    expect(lawn).toHaveLength(2);
    expect(lawn.filter((n) => n.props.accessibilityRole === 'header')).toHaveLength(1);
  });

  it('is a floating pill: absolute, 64 tall, radius 32, inset 12, 16 above the physical bottom edge', async () => {
    await renderTabs();
    expect(StyleSheet.flatten(host('floating-tab-bar')[0].props.style)).toMatchObject({
      position: 'absolute',
      height: 64,
      borderRadius: 32,
      left: 12,
      right: 12,
      bottom: 16, // NOT lifted by the 34pt bottom safe-area inset
    });
    expect(TAB_BAR_CLEARANCE).toBe(110);
  });

  it('has a translucent surface: a blur under a 72 percent white wash, clipped to the pill', async () => {
    await renderTabs();
    const bar = host('floating-tab-bar')[0];
    // The bar itself is not clipped and has no fill, so its shadow survives.
    const barStyle = StyleSheet.flatten(bar.props.style);
    expect(barStyle.overflow).toBeUndefined();
    expect(barStyle.backgroundColor).toBeUndefined();
    expect(barStyle.shadowOpacity).toBeGreaterThan(0);

    const blur = tree.root.findAll((n) => n.props.testID === 'floating-tab-bar-blur')[0];
    expect(blur.props.intensity).toBe(60);
    expect(blur.props.tint).toBe('light');

    // The clipped layer: first child of the bar, radius 32, inert.
    const surface = bar.children[0] as ReactTestInstance;
    expect(StyleSheet.flatten(surface.props.style)).toMatchObject({
      position: 'absolute',
      borderRadius: 32,
      overflow: 'hidden',
    });
    expect(surface.props.pointerEvents).toBe('none');
    expect(surface.props.accessibilityElementsHidden).toBe(true);
    const washes = surface.findAll(
      (n) =>
        typeof n.type === 'string' &&
        StyleSheet.flatten(n.props.style)?.backgroundColor === 'rgba(255, 255, 255, 0.72)',
    );
    expect(washes.length).toBeGreaterThan(0);
    // Still five tabs, all pressable.
    expect(
      tree.root.findAll((n) => n.props.accessibilityRole === 'tab' && typeof n.type === 'string'),
    ).toHaveLength(5);
  });

  it('follows Reduce Transparency when it is switched while the app runs', async () => {
    let listener: ((on: boolean) => void) | undefined;
    const originalAdd = AccessibilityInfo.addEventListener;
    AccessibilityInfo.addEventListener = jest.fn((event: string, fn: (on: boolean) => void) => {
      if (event === 'reduceTransparencyChanged') listener = fn;
      return { remove: jest.fn() };
    }) as unknown as typeof AccessibilityInfo.addEventListener;
    try {
      await renderTabs();
      await act(async () => {});
      expect(host('floating-tab-bar-solid')).toHaveLength(0);
      await act(async () => listener?.(true));
      expect(host('floating-tab-bar-solid')).toHaveLength(1);
      await act(async () => listener?.(false));
      expect(host('floating-tab-bar-solid')).toHaveLength(0);
    } finally {
      AccessibilityInfo.addEventListener = originalAdd;
    }
  });

  it('reads as solid white under Reduce Transparency: no blur, no wash, a surface fill', async () => {
    const original = AccessibilityInfo.isReduceTransparencyEnabled;
    AccessibilityInfo.isReduceTransparencyEnabled = jest.fn().mockResolvedValue(true);
    try {
      await renderTabs();
      await act(async () => {});
      expect(tree.root.findAll((n) => n.props.testID === 'floating-tab-bar-blur')).toHaveLength(0);
      const solid = host('floating-tab-bar-solid');
      expect(solid).toHaveLength(1);
      expect(StyleSheet.flatten(solid[0].props.style).backgroundColor).toBe(colors.surface);
      const surface = host('floating-tab-bar')[0].children[0] as ReactTestInstance;
      expect(
        surface.findAll(
          (n) =>
            typeof n.type === 'string' &&
            StyleSheet.flatten(n.props.style)?.backgroundColor === 'rgba(255, 255, 255, 0.72)',
        ),
      ).toHaveLength(0);
    } finally {
      AccessibilityInfo.isReduceTransparencyEnabled = original;
    }
  });

  it('active tab: primaryTint capsule (radius 26), semibold primary 11pt label; inactive: medium ink', async () => {
    await renderTabs();
    expect(tabStyle('Home')).toMatchObject({
      backgroundColor: colors.primaryTint,
      borderRadius: 26,
    });
    expect(labelStyle('Home')).toMatchObject({
      fontSize: 11,
      fontWeight: '600',
      color: colors.primary,
    });
    expect(tabStyle('Log').backgroundColor).toBeUndefined();
    expect(labelStyle('Log')).toMatchObject({ fontSize: 11, fontWeight: '500', color: colors.ink });

    await pressTab('Log');
    expect(selected()).toEqual(['Log']);
    expect(tabStyle('Log').backgroundColor).toBe(colors.primaryTint);
    expect(tabStyle('Home').backgroundColor).toBeUndefined();
  });

  const paddings = () =>
    tree.root
      .findAll((n) => typeof n.type === 'string' && n.props.contentContainerStyle !== undefined)
      .map((n) => StyleSheet.flatten(n.props.contentContainerStyle).paddingBottom);

  it('every tab screen pads its scroll content by the flat 110 (no safe-area inset added)', async () => {
    await renderTabs();
    for (const name of ['Profile', 'Lawn']) await pressTab(name);
    // Home, Profile, and Lawn are mounted scroll views; all clear the bar.
    expect(paddings()).toEqual([110, 110, 110]);
  });

  it('while a mow is in progress the clearance also clears the banner (52 + 10)', async () => {
    await renderTabs();
    for (const name of ['Profile', 'Lawn', 'Mow']) await pressTab(name);
    await pressLabel('Start');
    expect(BANNER_CLEARANCE).toBe(62);
    expect(paddings()).toEqual([172, 172, 172]);
    // The Mow tab never shows the banner, so it keeps the flat clearance.
    const timerRoot = tree.root
      .findByType(MowTimerScreen)
      .findAll((n) => typeof n.type === 'string' && n.props.style !== undefined)[0];
    expect(StyleSheet.flatten(timerRoot.props.style).paddingBottom).toBe(110);

    await pressTab('Home');
    await pressLabel('Finish mow'); // banner gone: back to the flat clearance
    expect(paddings()).toEqual([110, 110, 110]);
  });
});

describe('RootTabs - Mow is a real tab', () => {
  it('the Mow tab routes to the timer screen with the tab bar still visible', async () => {
    await renderTabs();
    expect(tree.root.findAllByType(MowTimerScreen)).toHaveLength(0); // lazy until visited

    await pressTab('Mow');

    expect(selected()).toEqual(['Mow']);
    expect(tree.root.findAllByType(MowTimerScreen)).toHaveLength(1);
    expect(json()).toContain('READY TO MOW');
    expect(json()).toContain('00:00');
    // The record screen has no header: nothing titles the tab.
    expect(json()).not.toContain('Mow Timer');
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Start' }).length).toBeGreaterThan(0);
    expect(host('floating-tab-bar')).toHaveLength(1);
  });

  it('cold start with a mow in progress opens on the Mow tab', async () => {
    const running = start(Date.now() - 65_000);
    await saveTimerState(running);

    await renderTabs(initialNavigationState(running));

    expect(selected()).toEqual(['Mow']);
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Pause' }).length).toBeGreaterThan(0);
    // All five tabs are still there to leave to.
    await pressTab('Home');
    expect(selected()).toEqual(['Home']);
  });
});

describe('RootTabs - in-progress banner', () => {
  it('hides on the Mow tab, shows on other tabs, and tapping it returns to the Mow tab', async () => {
    await renderTabs();
    await pressTab('Mow');
    await pressLabel('Start');
    expect(bannerShown()).toBe(false); // the Mow tab is the timer; no banner over it

    await pressTab('Home');
    expect(bannerShown()).toBe(true);
    expect(json()).toContain('MOWING');
    // Home reads the same store: its Start mow button yields to the banner.
    expect(json()).toContain('Your season');
    expect(json()).not.toContain('"Start mow"');

    await pressTab('Log');
    expect(bannerShown()).toBe(true);

    await act(async () => {
      tree.root
        .findByProps({ testID: 'mow-in-progress-open', accessibilityRole: 'button' })
        .props.onPress();
    });
    await flush();
    expect(selected()).toEqual(['Mow']);
    expect(bannerShown()).toBe(false);
  });

  it('Finish on the banner opens Save mow and returns the mounted Mow tab to Ready', async () => {
    await renderTabs();
    await pressTab('Mow');
    await pressLabel('Start');
    await pressTab('Home');

    await pressLabel('Finish mow');

    expect(json()).toContain('SAVE_MOW_SCREEN');
    expect(bannerShown()).toBe(false);
    // The Mow tab stayed mounted under Save mow; it must not still be running.
    const timer = tree.root.findByType(MowTimerScreen);
    expect(timer.findAllByProps({ accessibilityLabel: 'Pause' })).toHaveLength(0);
    expect(timer.findAllByProps({ accessibilityLabel: 'Start' }).length).toBeGreaterThan(0);
  });
});
