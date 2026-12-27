/**
 * The display face (bold Home, D-131): `assets/fonts/KlippaDisplay.ttf`,
 * Archivo Italic 800 at width 112, ASCII only, under the SIL OFL
 * (`assets/fonts/OFL.txt`). App loads it before the navigator renders and
 * records the outcome here; DisplayText reads it to pick the family or the
 * system fallback, so the app opens even when the load fails.
 */
export const DISPLAY_FONT_FAMILY = 'KlippaDisplay';

let available = false;

export function setDisplayFontAvailable(value: boolean): void {
  available = value;
}

export function isDisplayFontAvailable(): boolean {
  return available;
}
