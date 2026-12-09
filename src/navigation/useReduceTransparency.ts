import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether iOS Reduce Transparency is on, kept current while the app runs.
 * Starts false (the translucent look) until the first read answers. A failed
 * read keeps false and dev-logs: the bar's wash keeps labels readable anyway.
 */
export function useReduceTransparency(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let live = true;
    // Wrapped so a synchronous throw lands in the same catch.
    Promise.resolve()
      .then(() => AccessibilityInfo.isReduceTransparencyEnabled())
      .then((on) => {
        if (live) setEnabled(on === true);
      })
      .catch((e: unknown) => {
        if (__DEV__) console.warn(`[tab-bar] reduce transparency read failed: ${String(e)}`);
      });
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', (on) => {
      setEnabled(on === true);
    });
    return () => {
      live = false;
      sub?.remove();
    };
  }, []);
  return enabled;
}
