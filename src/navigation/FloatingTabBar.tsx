import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { RootTabParamList } from '../mow/navigation';
import { colors, shadows, typography } from '../theme';
import { TabIcon } from './TabIcons';
import { TAB_BAR_BOTTOM_GAP, TAB_BAR_HEIGHT, TAB_BAR_INSET } from './tabBarMetrics';

/** Inset of the tab capsules inside the pill; leaves a 52 tall, radius 26 capsule. */
const CAPSULE_INSET = 6;
const CAPSULE_RADIUS = (TAB_BAR_HEIGHT - CAPSULE_INSET * 2) / 2;

/**
 * The floating pill tab bar: five equal tabs in a white pill that hovers 16
 * above the physical bottom edge of the screen (per the spec, it does not
 * move up by the safe-area inset). It is absolutely positioned and takes no layout
 * space, so every tab screen pads its own content (see `useTabBarClearance`).
 *
 * Phase 1 is a near-opaque white with a soft shadow; the translucent blur
 * arrives with `expo-blur` in the native batch.
 */
export default function FloatingTabBar({
  state,
  descriptors,
  navigation,
}: BottomTabBarProps) {
  return (
    <View
      style={styles.bar}
      accessibilityRole="tablist"
      testID="floating-tab-bar"
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const { options } = descriptors[route.key];
        const label =
          typeof options.tabBarLabel === 'string'
            ? options.tabBarLabel
            : (options.title ?? route.name);

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name, route.params);
          }
        };
        const onLongPress = () => {
          navigation.emit({ type: 'tabLongPress', target: route.key });
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            onLongPress={onLongPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={options.tabBarAccessibilityLabel ?? `${label} tab`}
            testID={`tab-${route.name}`}
            style={[styles.tab, focused && styles.tabActive]}
          >
            <TabIcon
              name={route.name as keyof RootTabParamList}
              color={focused ? colors.primary : colors.ink}
            />
            <Text
              style={[styles.label, focused && styles.labelActive]}
              numberOfLines={1}
              allowFontScaling={false}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    bottom: TAB_BAR_BOTTOM_GAP,
    left: TAB_BAR_INSET,
    right: TAB_BAR_INSET,
    height: TAB_BAR_HEIGHT,
    borderRadius: TAB_BAR_HEIGHT / 2,
    padding: CAPSULE_INSET,
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: colors.tabBarSurface,
    ...shadows.tabBar,
  },
  tab: {
    flex: 1,
    borderRadius: CAPSULE_RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabActive: { backgroundColor: colors.primaryTint },
  label: {
    fontSize: typography.micro,
    fontWeight: '500',
    color: colors.ink,
  },
  labelActive: {
    fontWeight: '600',
    color: colors.primary,
  },
});
