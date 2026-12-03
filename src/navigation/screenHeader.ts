import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { colors, typography } from '../theme';

/**
 * Header/Title for every pushed screen (docs/design/redesign.md): a chevron-only
 * back button, a 17 semibold centered `ink` title, and an optional text action
 * on the right, all sitting flat on the ground (no rule, no shadow). The back
 * chevron and header buttons take `primary` through the tint.
 *
 * This is the native stack header configured once, not a hand-rolled bar, so
 * the back gesture, large-content viewer, and VoiceOver behavior stay native.
 * A screen adds a right action with `headerRight` and inherits the rest.
 */
export const pushedScreenHeaderOptions: NativeStackNavigationOptions = {
  headerBackButtonDisplayMode: 'minimal',
  headerStyle: { backgroundColor: colors.background },
  headerShadowVisible: false,
  headerTitleAlign: 'center',
  headerTitleStyle: {
    color: colors.ink,
    fontSize: typography.headerTitle,
    fontWeight: '600',
  },
  headerTintColor: colors.primary,
};
