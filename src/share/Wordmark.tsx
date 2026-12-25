import Svg, { Defs, G, LinearGradient, Path, Polygon, Stop } from 'react-native-svg';
import type { StyleProp, ViewStyle } from 'react-native';
import { colors } from '../theme';

/**
 * The Klippa brand wordmark, hand-ported from the delivered brand SVGs
 * (assets/brand/wordmark-gradient.svg = Wordmark-01.svg, and
 * assets/brand/wordmark-white.svg = Wordmark-02.svg). Path/polygon geometry and
 * gradient stops are copied VERBATIM from those files — no redraw.
 *
 * Both source SVGs share identical geometry (viewBox 0 0 1080 258); only fills
 * differ, so this is one component parameterized by `variant`:
 *   - 'gradient' (default): letterforms carry the light->dark green gradient,
 *     the tagline glyphs are solid dark green (#2e5e43). Used on the white card.
 *   - 'white': every shape is white. Used on the photo share card, over the
 *     scrim.
 *   - 'mark': the letterforms only, in one flat `color`. Same geometry with the
 *     viewBox cropped to 0 0 1080 194 and the tagline group dropped. Used as the
 *     Home header artwork, where the gradient is not allowed (functional chrome).
 *
 * `tagline` (default on, except for 'mark') keeps or drops the strapline. Without
 * it the viewBox is cropped to the letterforms (0 0 1080 194), whatever the
 * fill. The share card uses the gradient and white fills without a tagline.
 *
 * Gradient note: the source defines one linearGradient plus five xlink:href
 * references to it (same stops, slightly different coordinates). react-native-svg
 * handles xlink gradient inheritance unreliably, so each reference is expanded
 * here into a full standalone LinearGradient carrying the parent's stops and its
 * own coordinates. This is mechanical dereferencing, not consolidation: the six
 * gradients are preserved, and the direction is kept — x1 (light #66b287) on the
 * RIGHT, x2 (dark #2e5e43) on the left.
 */

const VIEWBOX_WIDTH = 1080;
const VIEWBOX_HEIGHT = 258;
/** Height of the letterforms alone: the 'mark' variant crops the tagline off. */
const MARK_VIEWBOX_HEIGHT = 194;

const STOP_LIGHT = '#66b287';
const STOP_DARK = '#2e5e43';

// Tagline glyphs (the outlined strapline under the wordmark). Solid fill.
// Verbatim `d` data; identical between the gradient and white source SVGs.
const TAGLINE_PATHS = [
  'M219.85,230.46l-1.65,9.35h10.7l-.67,3.9h-10.7l-1.74,9.71h12.04l-.71,3.95h-17.12l5.48-30.86h17.12l-.71,3.95h-12.04Z',
  'M255.15,226.55l4.59,25.58,13.77-25.58h5.39l-17.12,30.81h-5.88l-6.2-30.81h5.44Z',
  'M300.89,230.46l-1.65,9.35h10.7l-.67,3.9h-10.7l-1.74,9.71h12.04l-.71,3.95h-17.12l5.48-30.86h17.12l-.71,3.95h-12.04Z',
  'M351.03,228.64c1.6,1.39,2.41,3.19,2.41,5.41,0,.38-.06.96-.18,1.73-.36,1.98-1.27,3.8-2.74,5.45s-3.47,2.78-6,3.37l5.39,12.77h-6.06l-4.9-12.32h-3.92l-2.18,12.32h-5.08l5.48-30.81h10.7c3.12,0,5.48.69,7.09,2.08ZM348.18,234.49c0-1.27-.41-2.25-1.23-2.95-.82-.69-2.06-1.04-3.72-1.04h-5.62l-1.87,10.55h5.62c1.9,0,3.42-.47,4.57-1.42,1.14-.94,1.85-2.23,2.12-3.86.09-.44.13-.87.13-1.29Z',
  'M397.75,226.55l-13.73,19.64-2.01,11.17h-5.08l2.01-11.17-6.82-19.64h5.66l4.46,15.03,9.81-15.03h5.71Z',
  'M474.51,226.55l-5.48,30.81h-5.08l3.74-21.1-13.19,21.1h-3.52l-5.75-21.1-3.74,21.1h-5.08l5.48-30.81h5.48l6.6,24.16,15.11-24.16h5.44Z',
  'M496.44,256.04c-1.99-1.09-3.54-2.63-4.64-4.61-1.1-1.98-1.65-4.23-1.65-6.74,0-3.52.79-6.69,2.39-9.51,1.59-2.82,3.79-5.03,6.6-6.63s5.95-2.39,9.43-2.39c2.64,0,4.96.55,6.95,1.64,1.99,1.09,3.54,2.62,4.64,4.59,1.1,1.97,1.65,4.21,1.65,6.72,0,3.52-.8,6.69-2.38,9.53-1.59,2.84-3.79,5.05-6.6,6.65-2.81,1.6-5.97,2.39-9.47,2.39-2.62,0-4.92-.55-6.91-1.64ZM510.55,251.25c1.89-1.24,3.36-2.9,4.41-4.99,1.05-2.08,1.58-4.35,1.58-6.81,0-2.69-.77-4.81-2.3-6.36s-3.66-2.33-6.4-2.33c-2.44,0-4.6.61-6.49,1.84-1.89,1.23-3.35,2.87-4.39,4.94-1.04,2.07-1.56,4.34-1.56,6.83,0,2.69.76,4.82,2.3,6.38,1.53,1.57,3.65,2.35,6.35,2.35,2.44,0,4.6-.62,6.49-1.86Z',
  'M583.23,226.55l-14.67,30.81h-5.75l-2.41-23.32-11.01,23.32-5.71.04-3.3-30.86h5.39l1.96,25.09,11.41-25.09h5.7l2.05,24.96,10.88-24.96h5.44Z',
  'M626.67,233.78c1.83-2.39,4.07-4.26,6.73-5.61,2.66-1.34,5.43-2.02,8.31-2.02,3.3,0,6.1.81,8.4,2.42,2.3,1.61,3.77,3.9,4.39,6.85h-6.11c-.57-1.54-1.49-2.7-2.76-3.48-1.28-.78-2.85-1.17-4.73-1.17-2.05,0-3.96.46-5.73,1.38s-3.25,2.22-4.46,3.9c-1.2,1.68-2,3.64-2.39,5.85-.15.98-.22,1.8-.22,2.48,0,2.66.8,4.77,2.41,6.34,1.6,1.57,3.74,2.35,6.42,2.35,1.87,0,3.6-.39,5.17-1.18,1.57-.78,2.9-1.94,3.97-3.48h6.11c-1.69,2.96-3.97,5.23-6.82,6.83-2.85,1.6-5.93,2.39-9.23,2.39-2.56,0-4.84-.53-6.86-1.6-2.02-1.06-3.6-2.56-4.73-4.48-1.13-1.92-1.69-4.14-1.69-6.65,0-.95.09-1.95.27-3.02.53-3.01,1.72-5.72,3.54-8.11Z',
  'M677.24,256.04c-1.99-1.09-3.54-2.63-4.64-4.61-1.1-1.98-1.65-4.23-1.65-6.74,0-3.52.79-6.69,2.39-9.51,1.59-2.82,3.79-5.03,6.6-6.63s5.95-2.39,9.43-2.39c2.64,0,4.96.55,6.95,1.64,1.99,1.09,3.54,2.62,4.64,4.59,1.1,1.97,1.65,4.21,1.65,6.72,0,3.52-.79,6.69-2.39,9.53-1.59,2.84-3.79,5.05-6.6,6.65-2.81,1.6-5.97,2.39-9.47,2.39-2.62,0-4.92-.55-6.91-1.64ZM691.35,251.25c1.89-1.24,3.36-2.9,4.41-4.99,1.05-2.08,1.58-4.35,1.58-6.81,0-2.69-.77-4.81-2.3-6.36-1.53-1.55-3.66-2.33-6.4-2.33-2.44,0-4.6.61-6.49,1.84-1.89,1.23-3.35,2.87-4.39,4.94s-1.56,4.34-1.56,6.83c0,2.69.76,4.82,2.3,6.38,1.53,1.57,3.65,2.35,6.35,2.35,2.44,0,4.6-.62,6.49-1.86Z',
  'M728.73,226.55l-3.48,19.55c-.12.59-.18,1.2-.18,1.82,0,1.74.51,3.05,1.54,3.92,1.02.87,2.49,1.31,4.39,1.31,2.23,0,4.06-.59,5.51-1.77,1.44-1.18,2.37-2.94,2.78-5.28l3.48-19.55h5.08l-3.48,19.55c-.44,2.51-1.37,4.64-2.78,6.38-1.41,1.74-3.11,3.04-5.1,3.9-1.99.86-4.1,1.29-6.33,1.29-3.03,0-5.49-.77-7.38-2.31-1.89-1.54-2.83-3.77-2.83-6.69,0-.98.07-1.83.22-2.57l3.48-19.55h5.08Z',
  'M787.79,257.37h-5.08l-11.19-23.01-4.1,23.01h-5.08l5.48-30.86h5.08l11.23,22.96,4.06-22.96h5.08l-5.48,30.86Z',
  'M833.35,226.55l-.71,3.95h-8.25l-4.77,26.87h-5.08l4.77-26.87h-8.29l.71-3.95h21.62Z',
  'M852.48,256.77c-1.52-.61-2.72-1.49-3.61-2.66s-1.34-2.55-1.34-4.15c0-.21.03-.58.09-1.11h5.04c-.12,1.36.28,2.49,1.2,3.39.92.9,2.24,1.35,3.97,1.35,1.84,0,3.28-.38,4.32-1.13,1.04-.75,1.56-1.84,1.56-3.26,0-.86-.26-1.59-.78-2.19-.52-.61-1.17-1.12-1.96-1.53-.79-.41-1.88-.9-3.28-1.46-1.84-.77-3.32-1.46-4.41-2.08-1.1-.62-2.04-1.48-2.83-2.57-.79-1.09-1.18-2.47-1.18-4.12,0-1.83.48-3.44,1.43-4.81s2.27-2.43,3.95-3.17c1.68-.74,3.57-1.11,5.68-1.11s3.93.35,5.46,1.04c1.53.69,2.69,1.67,3.48,2.93.79,1.26,1.14,2.73,1.05,4.41h-5.35c.12-1.21-.25-2.22-1.11-3.04-.86-.81-2.11-1.22-3.74-1.22-1.72,0-3.1.39-4.12,1.17s-1.54,1.84-1.54,3.17c0,.83.26,1.54.78,2.15.52.61,1.18,1.12,1.98,1.55.8.43,1.89.94,3.25,1.53,1.84.83,3.32,1.57,4.44,2.22s2.07,1.53,2.87,2.64c.8,1.11,1.2,2.47,1.2,4.1,0,1.71-.48,3.24-1.43,4.59-.95,1.35-2.29,2.39-4.01,3.15-1.72.75-3.7,1.13-5.93,1.13-1.9,0-3.61-.3-5.13-.91Z',
];

// The six dereferenced letterform gradients. Coordinates verbatim from the
// source's linear-gradient / linear-gradient-2..6; stops shared (light->dark).
const LETTER_GRADIENTS = [
  { id: 'wm-grad-1', x1: 1080.12, y1: 96.32, x2: 36.7, y2: 96.32 },
  { id: 'wm-grad-2', x1: 1080.12, y1: 96.32, x2: 36.7, y2: 96.32 },
  { id: 'wm-grad-3', x1: 1080.12, y1: 97.33, x2: 36.7, y2: 97.33 },
  { id: 'wm-grad-4', x1: 1080.11, y1: 97.33, x2: 36.7, y2: 97.33 },
  { id: 'wm-grad-5', x1: 1080.12, y1: 97.33, x2: 36.71, y2: 97.33 },
  { id: 'wm-grad-6', x1: 1080, y1: 97.33, x2: 36.57, y2: 97.33 },
];

// The KLIPPA letterforms, in source order. K/L/I are polygons; the two P's and
// the A are paths. Each maps to its own gradient (used only in the gradient
// variant). Geometry copied verbatim.
const LETTER_POLYGONS = [
  {
    gradient: 'wm-grad-1',
    points:
      '67.06 .32 0 192.31 58.93 192.31 75.18 147.85 103.63 121.58 128.02 192.31 201.17 192.31 158.49 83.18 260.09 .32 187.96 .32 102.62 72.06 129.03 1.33 67.06 .32',
  },
  {
    gradient: 'wm-grad-2',
    points:
      '282.45 .32 217.42 192.31 369.82 192.31 388.11 141.79 295.65 142.8 344.42 1.33 282.45 .32',
  },
  {
    gradient: 'wm-grad-3',
    points: '460.24 1.33 397.25 193.32 458.21 191.3 523.24 1.33 460.24 1.33',
  },
];

const LETTER_PATHS = [
  {
    gradient: 'wm-grad-4',
    d: 'M684.15,3.35c-5.2-1.46-10.61-2.02-16.01-2.02h-114.42l-65.02,191.99h58.93l20.32-60.63s52.83,4.04,79.25-4.04c26.42-8.08,48.77-28.29,58.93-64.67,9.02-32.33,3.62-53.49-21.97-60.63ZM643.59,58.52l-5.93,17.72c-2.8,8.37-10.67,14-19.55,14h-37.98l14.22-42.44h41.47c5.59,0,9.53,5.44,7.76,10.71Z',
  },
  {
    gradient: 'wm-grad-5',
    d: 'M883.28,3.35c-5.2-1.46-10.61-2.02-16.01-2.02h-114.42l-65.02,191.99h58.93l20.32-60.63s52.83,4.04,79.25-4.04c26.42-8.08,48.77-28.29,58.93-64.67,9.02-32.33,3.62-53.49-21.97-60.63ZM842.73,58.52l-5.93,17.72c-2.8,8.37-10.67,14-19.55,14h-37.98l14.22-42.44h41.47c5.59,0,9.53,5.44,7.76,10.71Z',
  },
  {
    gradient: 'wm-grad-6',
    d: 'M1000.75,1.33l-138.17,191.99h60.96l18.29-28.29h75.18v26.27h62.99V1.33h-79.25ZM974.34,118.55l40.64-60.63,2.03,60.63h-42.67Z',
  },
];

export type WordmarkVariant = 'gradient' | 'white' | 'mark';

type Props = {
  /** 'gradient' (white card), 'white' (over the photo scrim), or 'mark' (flat, no tagline). */
  variant?: WordmarkVariant;
  /** Rendered width in px; height derives from the variant's aspect ratio. */
  width?: number;
  /**
   * Rendered height in px. When given it wins over `width`, which is then
   * derived from the aspect ratio (the Home header sizes the mark by height).
   */
  height?: number;
  /** Flat fill for the 'mark' variant. Ignored by the other variants. */
  color?: string;
  /** Draw the strapline under the letters. Defaults to true, false for 'mark'. */
  tagline?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** The rendered height of a mark drawn `width` wide, so a layout can place what sits beside it. */
export function wordmarkHeight(width: number, tagline: boolean): number {
  return (width * (tagline ? VIEWBOX_HEIGHT : MARK_VIEWBOX_HEIGHT)) / VIEWBOX_WIDTH;
}

export default function Wordmark({
  variant = 'gradient',
  width = 520,
  height,
  color = STOP_DARK,
  tagline,
  style,
  testID,
}: Props) {
  const isWhite = variant === 'white';
  const isMark = variant === 'mark';
  const showTagline = tagline ?? !isMark;
  const viewBoxHeight = showTagline ? VIEWBOX_HEIGHT : MARK_VIEWBOX_HEIGHT;
  const renderedHeight = height ?? (width * viewBoxHeight) / VIEWBOX_WIDTH;
  const renderedWidth =
    height !== undefined ? (height * VIEWBOX_WIDTH) / viewBoxHeight : width;
  const usesGradient = !isWhite && !isMark;
  const taglineFill = isWhite ? colors.onPhoto : STOP_DARK;
  const letterFill = (gradientId: string) =>
    isMark ? color : isWhite ? colors.onPhoto : `url(#${gradientId})`;

  return (
    <Svg
      width={renderedWidth}
      height={renderedHeight}
      viewBox={`0 0 ${VIEWBOX_WIDTH} ${viewBoxHeight}`}
      accessible
      accessibilityLabel="Klippa"
      testID={testID}
      style={style}
    >
      {usesGradient && (
        <Defs>
          {LETTER_GRADIENTS.map((g) => (
            <LinearGradient
              key={g.id}
              id={g.id}
              x1={g.x1}
              y1={g.y1}
              x2={g.x2}
              y2={g.y2}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={STOP_LIGHT} />
              <Stop offset="1" stopColor={STOP_DARK} />
            </LinearGradient>
          ))}
        </Defs>
      )}

      {showTagline && (
        <G>
          {TAGLINE_PATHS.map((d, i) => (
            <Path key={`tagline-${i}`} d={d} fill={taglineFill} />
          ))}
        </G>
      )}

      {LETTER_POLYGONS.map((p, i) => (
        <Polygon key={`poly-${i}`} points={p.points} fill={letterFill(p.gradient)} />
      ))}
      {LETTER_PATHS.map((p, i) => (
        <Path key={`letter-${i}`} d={p.d} fill={letterFill(p.gradient)} />
      ))}
    </Svg>
  );
}
