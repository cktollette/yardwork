import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { DISPLAY_FONT_FAMILY, setDisplayFontAvailable } from './displayFont';

/**
 * Load the display face before the navigator renders. Resolves either way: a
 * failed load is dev-logged and DisplayText falls back to the system font.
 */
export function useDisplayFont(): boolean {
  const [loaded, error] = useFonts({
    [DISPLAY_FONT_FAMILY]: require('../../assets/fonts/KlippaDisplay.ttf'),
  });
  useEffect(() => {
    if (error && __DEV__) console.warn(`[font] display font failed to load: ${String(error)}`);
  }, [error]);
  setDisplayFontAvailable(loaded && !error);
  return loaded || error !== null;
}
