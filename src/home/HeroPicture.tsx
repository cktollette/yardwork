import { useState, type ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import LawnArt from '../lawn/LawnArt';
import type { LawnArtZone } from '../lawn/lawnArtGeometry';
import Wordmark from '../share/Wordmark';
import { colors } from '../theme';

/** One scrim stop: where (0 to 1, top to bottom) and how dark `heroScrim` is there. */
export type ScrimStop = { at: number; opacity: number };

export const WORDMARK_HEIGHT = 22;
export const WORDMARK_GAP = 12;

type Props = {
  /** The After photo, or null for the plain picture. */
  photoUri: string | null;
  /** Height with a photo, and height when plain (also after a photo fails to load). */
  photoHeight: number;
  plainHeight: number;
  /** Scrim over a photo. The plain ground needs none (white on `deepGreen` passes). */
  scrim: readonly ScrimStop[];
  /** Zones for `LawnArt` on the plain ground (the map's stand-in), if any. */
  lawn?: LawnArtZone[];
  /** Height kept clear for the text at the bottom, under the art. */
  artReserve?: number;
  /** Text laid over the bottom of the picture (Season and Lawn heroes). */
  children?: ReactNode;
  testID?: string;
  /** The drawn height (it changes when a photo fails), for the status bar. */
  onHeight?: (height: number) => void;
};

/**
 * The top of Home (bold-home.md, D-131): a picture edge to edge under the
 * status bar, with the white wordmark centered 12 under the safe area. A
 * photo when there is one (never a stock or invented picture), else the plain
 * `deepGreen` ground. A photo that fails to load falls back to plain: a
 * picture failure is never an error screen.
 */
export default function HeroPicture({
  photoUri,
  photoHeight,
  plainHeight,
  scrim,
  lawn,
  artReserve = 200,
  children,
  testID,
  onHeight,
}: Props) {
  const insets = useSafeAreaInsets();
  const [failed, setFailed] = useState<string | null>(null);
  const uri = photoUri !== null && photoUri !== failed ? photoUri : null;
  const height = uri !== null ? photoHeight : plainHeight;
  const top = insets.top + WORDMARK_GAP;
  return (
    <View
      style={[styles.picture, { height }]}
      testID={testID}
      onLayout={onHeight ? (e) => onHeight(e.nativeEvent.layout.height) : undefined}
    >
      {/* The picture itself is decoration: its content is in the text. */}
      <View
        style={StyleSheet.absoluteFill}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {uri !== null ? (
          <>
            <Image
              source={{ uri }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
              onError={() => {
                if (__DEV__) console.warn('[home] hero photo failed to load; plain instead');
                setFailed(uri);
              }}
              testID="hero-photo"
            />
            <Scrim stops={scrim} />
          </>
        ) : (
          lawn !== undefined &&
          lawn.length > 0 && (
            <View style={[styles.art, { top: top + WORDMARK_HEIGHT + 16 }]} testID="hero-lawn-art">
              <LawnArt
                zones={lawn}
                height={Math.max(0, Math.min(200, height - top - WORDMARK_HEIGHT - 16 - artReserve))}
              />
            </View>
          )
        )}
        <View style={[styles.wordmark, { top }]}>
          <Wordmark
            variant="mark"
            color={colors.onPhoto}
            height={WORDMARK_HEIGHT}
            testID="home-wordmark"
          />
        </View>
      </View>
      {children}
    </View>
  );
}

function Scrim({ stops }: { stops: readonly ScrimStop[] }) {
  if (stops.length === 0) return null;
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="heroScrim" x1="0" y1="0" x2="0" y2="1">
          {stops.map((s) => (
            <Stop key={s.at} offset={s.at} stopColor={colors.heroScrim} stopOpacity={s.opacity} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#heroScrim)" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  picture: { backgroundColor: colors.deepGreen, overflow: 'hidden' },
  wordmark: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  art: { position: 'absolute', left: 32, right: 32, alignItems: 'stretch', opacity: 0.9 },
});
