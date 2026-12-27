import { useFonts } from 'expo-font';
import { useEffect, useState } from 'react';
import { DISPLAY_FONT_FAMILY, setDisplayFontAvailable } from './displayFont';

/** A load that hangs this long opens the app on the fallback face. */
export const DISPLAY_FONT_TIMEOUT_MS = 3000;

/**
 * Load the display face before the navigator renders. Resolves either way: a
 * failed or hung load is dev-logged and DisplayText falls back to the system
 * font, so the app always opens.
 */
export function useDisplayFont(): boolean {
  const [loaded, error] = useFonts({
    [DISPLAY_FONT_FAMILY]: require('../../assets/fonts/KlippaDisplay.ttf'),
  });
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    if (loaded || error) return;
    const id = setTimeout(() => {
      if (__DEV__) console.warn('[font] display font load timed out, using the fallback');
      setTimedOut(true);
    }, DISPLAY_FONT_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [loaded, error]);
  useEffect(() => {
    if (error && __DEV__) console.warn(`[font] display font failed to load: ${String(error)}`);
  }, [error]);
  // Set during render on purpose: App renders nothing that reads it until this
  // hook returns true, so every DisplayText sees the final value.
  setDisplayFontAvailable(loaded && !error);
  return loaded || error !== null || timedOut;
}
