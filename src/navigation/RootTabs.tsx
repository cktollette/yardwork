import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StyleSheet, View } from 'react-native';
import HomeScreen from '../home/HomeScreen';
import LawnHomeScreen from '../lawn/LawnHomeScreen';
import MowInProgressBanner from '../mow/MowInProgressBanner';
import MowListScreen from '../mow/MowListScreen';
import MowTimerScreen from '../mow/MowTimerScreen';
import type { RootTabParamList } from '../mow/navigation';
import ProfileScreen from '../profile/ProfileScreen';
import Wordmark from '../share/Wordmark';
import { colors } from '../theme';
import FloatingTabBar from './FloatingTabBar';

export { TAB_BAR_CLEARANCE, useTabBarClearance } from './tabBarMetrics';

const Tab = createBottomTabNavigator<RootTabParamList>();

/** Home's header artwork: the mark-only wordmark, flat `primary`, 22 tall. */
function HomeHeaderTitle() {
  return <Wordmark variant="mark" color={colors.primary} height={22} testID="home-wordmark" />;
}

/**
 * The five tabs, in order: Home, Profile, Mow, Log, Lawn. Mow is a real tab
 * (the record screen, with the tab bar visible), not a pushed flow. The bar is
 * the floating pill; it takes no layout space.
 */
export default function RootTabs() {
  return (
    <View style={styles.root}>
      <Tab.Navigator
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{
          // Only Home keeps a navigator header (its wordmark); it sits flat on
          // the ground: no rule, no shadow.
          headerStyle: styles.header,
          headerShadowVisible: false,
          headerTintColor: colors.ink,
          headerTitleStyle: styles.headerTitle,
        }}
      >
        <Tab.Screen
          name="Home"
          component={HomeScreen}
          options={{
            title: 'Klippa',
            tabBarLabel: 'Home',
            headerTitle: HomeHeaderTitle,
            headerTitleAlign: 'center',
          }}
        />
        <Tab.Screen
          name="Profile"
          component={ProfileScreen}
          // No title bar: the identity row starts under the status bar.
          options={{ title: 'Profile', tabBarLabel: 'Profile', headerShown: false }}
        />
        <Tab.Screen
          name="Mow"
          component={MowTimerScreen}
          // The record screen has no header: its readout sits on the ground.
          options={{ title: 'Mow', tabBarLabel: 'Mow', headerShown: false }}
        />
        <Tab.Screen
          name="Log"
          component={MowListScreen}
          // Header/Large is drawn by the screen itself, on the ground.
          options={{ title: 'Log', tabBarLabel: 'Log', headerShown: false }}
        />
        <Tab.Screen
          name="Lawn"
          component={LawnHomeScreen}
          // Header/Large is drawn by the screen itself, on the ground.
          options={{ title: 'Lawn', tabBarLabel: 'Lawn', headerShown: false }}
        />
      </Tab.Navigator>
      {/* Floats above the tab bar on every tab but Mow while a mow is in progress. */}
      <MowInProgressBanner />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    backgroundColor: colors.background,
  },
  headerTitle: {
    color: colors.ink,
  },
});
