import { useContext } from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

/**
 * Geometry of the floating pill tab bar (docs/design/redesign.md, TabBar). It
 * lives apart from RootTabs so tab screens can import it without an import
 * cycle (RootTabs imports every tab screen).
 */

/** Height of the pill. */
export const TAB_BAR_HEIGHT = 64;
/** Horizontal inset of the pill (and of the in-progress banner above it). */
export const TAB_BAR_INSET = 12;
/** Gap between the pill and the bottom safe-area edge. */
export const TAB_BAR_BOTTOM_GAP = 16;
/** Gap between the pill and the in-progress banner floating above it. */
export const BANNER_GAP = 10;

/**
 * The floating bar takes no layout space, so every tab screen pads the bottom
 * of its scroll content by this much (bar + gap + breathing room) so the last
 * row clears it. Add the bottom safe-area inset on top: use
 * `useTabBarClearance()` rather than this constant alone.
 */
export const TAB_BAR_CLEARANCE = 110;

/**
 * Bottom padding for a tab screen's scroll content: `TAB_BAR_CLEARANCE` plus
 * the bottom safe-area inset the bar itself sits above. Reads the context
 * directly (0 without a provider) so a screen rendered bare still works.
 */
export function useTabBarClearance(): number {
  const insets = useContext(SafeAreaInsetsContext);
  return TAB_BAR_CLEARANCE + (insets?.bottom ?? 0);
}
