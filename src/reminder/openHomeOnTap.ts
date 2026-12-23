/** The slice of the navigation ref the tap handler needs. */
export interface TapNavigation {
  isReady(): boolean;
  getRootState(): { index?: number; routes: { name: string }[] } | undefined;
  navigate(name: 'Tabs', params: { screen: 'Home' }): void;
}

/**
 * Tapping the pre-emergent reminder or the Yard Report opens Home, but only from the tabs: a
 * pushed screen (Save mow, Mow edit, the lawn editor, the equipment form) may
 * hold unsaved input, and navigating to Tabs would pop it. Returns whether it
 * navigated.
 */
export function openHomeOnTap(nav: TapNavigation): boolean {
  if (!nav.isReady()) return false;
  const root = nav.getRootState();
  if (!root || root.routes.length === 0) return false;
  const top = root.routes[root.index ?? root.routes.length - 1];
  if (top?.name !== 'Tabs') return false;
  nav.navigate('Tabs', { screen: 'Home' });
  return true;
}
