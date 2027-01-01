import Mapbox from '@rnmapbox/maps';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useActivityBackfill } from './src/activity/useActivityBackfill';
import LawnAlbumCompareScreen from './src/album/LawnAlbumCompareScreen';
import LawnAlbumPhotoScreen from './src/album/LawnAlbumPhotoScreen';
import LawnAlbumScreen from './src/album/LawnAlbumScreen';
import { analytics, createScreenTracker, initAnalytics } from './src/analytics';
import { useSmokeSeed } from './src/dev/useSmokeSeed';
import EquipmentFormScreen from './src/equipment/EquipmentFormScreen';
import GarageScreen from './src/equipment/GarageScreen';
import LawnDrawScreen from './src/lawn/LawnDrawScreen';
import MowDetailScreen from './src/mow/MowDetailScreen';
import MowEditScreen from './src/mow/MowEditScreen';
import MowSavedScreen from './src/mow/MowSavedScreen';
import type { RootStackParamList } from './src/mow/navigation';
import SaveMowScreen from './src/mow/SaveMowScreen';
import { useInProgressTimer } from './src/mow/useInProgressTimer';
import PatternPlannerScreen from './src/pattern/PatternPlannerScreen';
import { initialNavigationState } from './src/navigation/initialState';
import FirstRunScreen from './src/firstRun/FirstRunScreen';
import { useFirstRunGate } from './src/firstRun/useFirstRunGate';
import { useDisplayFont } from './src/theme/useDisplayFont';
import RootTabs from './src/navigation/RootTabs';
import { openHomeOnTap, reminderService } from './src/reminder';
import { pushedScreenHeaderOptions } from './src/navigation/screenHeader';
import StatsScreen from './src/stats/StatsScreen';
import YardReportScreen, { yardReportTitle } from './src/report/YardReportScreen';
import { colors } from './src/theme';
import LawnCameraHost from './src/camera/LawnCameraHost';

// Set the Mapbox public access token once at app start, before any MapView
// renders. Loaded from the env; null when unset so no token is baked in.
Mapbox.setAccessToken(process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN ?? null);
// Opt out of Mapbox's usage telemetry (event collection). App-init scope,
// alongside the token so it's set before any MapView renders.
Mapbox.setTelemetryEnabled(false);

// Anonymous usage events and crash reports (D-093). Release builds only: a
// no-op in development and under test. What is sent is fixed by the privacy
// policy; see src/analytics/AnalyticsService.ts.
void initAnalytics();

const Stack = createNativeStackNavigator<RootStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();
// Records the focused screen's route name when it changes. Never its params.
const trackScreen = createScreenTracker(analytics);

export default function App() {
  // Resolve any in-progress mow BEFORE the navigator mounts, so a resumed timer
  // opens directly on the Mow tab with no flash of Home first. The
  // read is a fast AsyncStorage hit; until it lands we render a bare themed
  // background rather than the navigator.
  const timer = useInProgressTimer();
  // Development smoke runs only: write the demo data before any screen reads.
  const seeded = useSmokeSeed();
  // A new install opens the first-run flow before Home renders (D-129).
  const firstRun = useFirstRunGate(timer.loaded && seeded);
  // The slanted display face for Home's numbers (D-131); a failed load falls back.
  const fontReady = useDisplayFont();
  // Tapping the pre-emergent reminder or the Yard Report opens Home from the tabs, never over a
  // pushed form (a cold start lands on Home anyway, unless a mow is running).
  useEffect(() => reminderService.onTap(() => openHomeOnTap(navigationRef)), []);
  // Late steps and distance from a watch: re-read recent mows that have none.
  useActivityBackfill();
  if (!timer.loaded || !seeded || !firstRun.loaded || !fontReady) {
    return (
      <SafeAreaProvider>
        <View style={{ flex: 1, backgroundColor: colors.background }} />
        <StatusBar style="auto" />
      </SafeAreaProvider>
    );
  }

  // Resume: open on the Mow tab (the live timer, tab bar visible). Idle: the
  // default state (Home tab).
  const initialState = initialNavigationState(timer.state, firstRun.show);

  return (
    <SafeAreaProvider>
      <NavigationContainer
        ref={navigationRef}
        initialState={initialState}
        onReady={() => trackScreen(navigationRef.getRootState())}
        onStateChange={trackScreen}
      >
        {/* Root stack: the tabs are the base screen (the Mow timer is one of
            them); Save mow, Mow detail, and the full-screen lawn editor push
            ABOVE the tabs, covering the tab bar. Every pushed screen takes
            the Header/Title look (chevron-only back, centered 17 semibold
            title, flat on the ground) from one shared options object. */}
        <Stack.Navigator screenOptions={pushedScreenHeaderOptions}>
          <Stack.Screen
            name="Tabs"
            component={RootTabs}
            options={{ headerShown: false }}
          />
          {/* Shown once to a new install (D-129): full screen over the tabs,
              no swipe down. Lawn drawing and Save mow open above it. */}
          <Stack.Screen
            name="FirstRun"
            component={FirstRunScreen}
            options={{
              headerShown: false,
              presentation: 'fullScreenModal',
              gestureEnabled: false,
            }}
          />
          <Stack.Screen
            name="Statistics"
            component={StatsScreen}
            options={{ title: 'Statistics' }}
          />
          <Stack.Screen
            name="YardReport"
            component={YardReportScreen}
            options={() => ({ title: yardReportTitle(Date.now()) })}
          />
          <Stack.Screen
            name="SaveMow"
            component={SaveMowScreen}
            options={({ route }) => ({
              title: route.params.manual ? 'Log a past mow' : 'Save mow',
            })}
          />
          {/* Shown once after a save. No header and no swipe back: the only
              ways out are Share mow and Done, so the flow cannot land back on
              a Save form whose mow is already saved. */}
          <Stack.Screen
            name="MowSaved"
            component={MowSavedScreen}
            options={{ headerShown: false, gestureEnabled: false }}
          />
          <Stack.Screen
            name="MowDetail"
            component={MowDetailScreen}
            options={{ title: 'Mow' }}
          />
          <Stack.Screen
            name="MowEdit"
            component={MowEditScreen}
            options={{ title: 'Edit mow' }}
          />
          <Stack.Screen
            name="LawnDraw"
            component={LawnDrawScreen}
            options={{ headerShown: false }}
          />
          {/* The Lawn Album (D-135): a pushed grid, then the dark viewer full screen. */}
          <Stack.Screen
            name="LawnAlbum"
            component={LawnAlbumScreen}
            options={{ title: 'Lawn Album' }}
          />
          <Stack.Screen
            name="LawnAlbumPhoto"
            component={LawnAlbumPhotoScreen}
            options={{ headerShown: false, presentation: 'fullScreenModal' }}
          />
          {/* No swipe down: a drag on the photos moves the divider instead. */}
          <Stack.Screen
            name="LawnAlbumCompare"
            component={LawnAlbumCompareScreen}
            options={{ headerShown: false, presentation: 'fullScreenModal', gestureEnabled: false }}
          />
          <Stack.Screen
            name="PatternPlanner"
            component={PatternPlannerScreen}
            options={{ title: 'Pattern' }}
          />
          <Stack.Screen
            name="Garage"
            component={GarageScreen}
            options={{ title: 'Garage' }}
          />
          <Stack.Screen
            name="EquipmentForm"
            component={EquipmentFormScreen}
            options={{ title: 'Equipment' }}
          />
        </Stack.Navigator>
      </NavigationContainer>
      {/* Klippa's camera (D-124): opened by takeLawnPhoto from any screen. */}
      <LawnCameraHost />
      <StatusBar style="auto" />
    </SafeAreaProvider>
  );
}
