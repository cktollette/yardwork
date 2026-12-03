import Mapbox from '@rnmapbox/maps';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import EquipmentFormScreen from './src/equipment/EquipmentFormScreen';
import GarageScreen from './src/equipment/GarageScreen';
import LawnDrawScreen from './src/lawn/LawnDrawScreen';
import MowDetailScreen from './src/mow/MowDetailScreen';
import MowSavedScreen from './src/mow/MowSavedScreen';
import type { RootStackParamList } from './src/mow/navigation';
import SaveMowScreen from './src/mow/SaveMowScreen';
import { useInProgressTimer } from './src/mow/useInProgressTimer';
import { initialNavigationState } from './src/navigation/initialState';
import RootTabs from './src/navigation/RootTabs';
import { pushedScreenHeaderOptions } from './src/navigation/screenHeader';
import StatsScreen from './src/stats/StatsScreen';
import { colors } from './src/theme';

// Set the Mapbox public access token once at app start, before any MapView
// renders. Loaded from the env; null when unset so no token is baked in.
Mapbox.setAccessToken(process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN ?? null);
// Opt out of Mapbox's usage telemetry (event collection). App-init scope,
// alongside the token so it's set before any MapView renders.
Mapbox.setTelemetryEnabled(false);

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  // Resolve any in-progress mow BEFORE the navigator mounts, so a resumed timer
  // opens directly on the Mow tab with no flash of Home first. The
  // read is a fast AsyncStorage hit; until it lands we render a bare themed
  // background rather than the navigator.
  const timer = useInProgressTimer();
  if (!timer.loaded) {
    return (
      <SafeAreaProvider>
        <View style={{ flex: 1, backgroundColor: colors.background }} />
        <StatusBar style="auto" />
      </SafeAreaProvider>
    );
  }

  // Resume: open on the Mow tab (the live timer, tab bar visible). Idle: the
  // default state (Home tab).
  const initialState = initialNavigationState(timer.state);

  return (
    <SafeAreaProvider>
      <NavigationContainer initialState={initialState}>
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
          <Stack.Screen
            name="Statistics"
            component={StatsScreen}
            options={{ title: 'Statistics' }}
          />
          <Stack.Screen
            name="SaveMow"
            component={SaveMowScreen}
            options={{ title: 'Save mow' }}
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
            name="LawnDraw"
            component={LawnDrawScreen}
            options={{ headerShown: false }}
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
      <StatusBar style="auto" />
    </SafeAreaProvider>
  );
}
