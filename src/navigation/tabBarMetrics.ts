import { isIdle } from '../mow/mowSegments';
import { useInProgressTimer } from '../mow/useInProgressTimer';

/**
 * Geometry of the floating pill tab bar and the in-progress banner above it
 * (docs/design/redesign.md, TabBar). It lives apart from RootTabs so tab
 * screens can import it without an import cycle (RootTabs imports every tab
 * screen).
 *
 * Everything is measured from the PHYSICAL bottom edge of the screen, as drawn
 * in the spec: the bar does not move up by the bottom safe-area inset.
 */

/** Height of the pill. */
export const TAB_BAR_HEIGHT = 64;
/** Horizontal inset of the pill (and of the in-progress banner above it). */
export const TAB_BAR_INSET = 12;
/** Gap between the pill and the bottom edge of the screen. */
export const TAB_BAR_BOTTOM_GAP = 16;
/** Height of the in-progress banner capsule. */
export const BANNER_HEIGHT = 52;
/** Gap between the pill and the in-progress banner floating above it. */
export const BANNER_GAP = 10;

/**
 * The floating bar takes no layout space, so every tab screen pads the bottom
 * of its scroll content by this much (gap + bar + breathing room) so the last
 * row clears it.
 */
export const TAB_BAR_CLEARANCE = 110;
/** Extra clearance while the in-progress banner floats above the bar. */
export const BANNER_CLEARANCE = BANNER_HEIGHT + BANNER_GAP;

/**
 * Bottom padding for a tab screen's content: the flat `TAB_BAR_CLEARANCE`,
 * plus the banner's height and gap while a mow is in progress (running or
 * paused) so the last row clears the banner too. Pass `{ banner: false }` on
 * the Mow tab, where the banner never shows.
 */
export function useTabBarClearance(options?: { banner?: boolean }): number {
  const timer = useInProgressTimer();
  const bannerShowing =
    options?.banner !== false && timer.loaded && !isIdle(timer.state);
  return TAB_BAR_CLEARANCE + (bannerShowing ? BANNER_CLEARANCE : 0);
}
