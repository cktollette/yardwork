import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { RootTabParamList } from '../mow/navigation';
import { colors, shadows, typography } from '../theme';
import { TabIcon } from './TabIcons';
import { TAB_BAR_BOTTOM_GAP, TAB_BAR_HEIGHT, TAB_BAR_INSET } from './tabBarMetrics';
import { useReduceTransparency } from './useReduceTransparency';

/** Inset of the tab capsules inside the pill; leaves a 52 tall, radius 26 capsule. */
const CAPSULE_INSET = 6;
const CAPSULE_RADIUS = (TAB_BAR_HEIGHT - CAPSULE_INSET * 2) / 2;

/**
 * The floating pill tab bar: five equal tabs in a white pill that hovers 16
 * above the physical bottom edge of the screen (per the spec, it does not
 * move up by the safe-area inset). It is absolutely positioned and takes no layout
 * space, so every tab screen pads its own content (see `useTabBarClearance`).
 *
 * The surface is translucent: a blur of whatever scrolls beneath, under a 72
 * percent white wash (`tabBarSurface`). The blur and wash sit in their own
 * clipped layer so the pill itself is not clipped and keeps its shadow. With
 * Reduce Transparency on, the bar must read as solid white. iOS's own blur
 * fallback is not guaranteed to be white, so the flag is read and the blur and
 * wash are dropped for a solid `surface` fill.
 */

/**
 * expo-blur intensity (1 to 100) for the spec's 26 pt blur. The scale is not
 * in points, so this is a starting value to tune on a device.
 */
export const TAB_BAR_BLUR_INTENSITY = 60;

export default function FloatingTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const solid = useReduceTransparency();
  return (
    <View style={styles.bar} accessibilityRole="tablist" testID="floating-tab-bar">
      {/* Decorative surface: never a touch target, never read by VoiceOver. */}
      <View
        style={styles.surface}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {solid ? (
          <View style={[StyleSheet.absoluteFill, styles.solid]} testID="floating-tab-bar-solid" />
        ) : (
          <>
            <BlurView
              intensity={TAB_BAR_BLUR_INTENSITY}
              tint="light"
              style={StyleSheet.absoluteFill}
              testID="floating-tab-bar-blur"
            />
            <View style={[StyleSheet.absoluteFill, styles.wash]} />
          </>
        )}
      </View>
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
    ...shadows.tabBar,
  },
  // The clip lives here, not on the bar: clipping the bar would cut its shadow.
  surface: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: TAB_BAR_HEIGHT / 2,
    overflow: 'hidden',
  },
  wash: { backgroundColor: colors.tabBarSurface },
  // Reduce Transparency: the spec's solid white bar.
  solid: { backgroundColor: colors.surface },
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
