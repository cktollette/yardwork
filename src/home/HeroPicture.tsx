import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import LawnArt from '../lawn/LawnArt';
import type { LawnArtZone } from '../lawn/lawnArtGeometry';
import Wordmark from '../share/Wordmark';
import { colors } from '../theme';
import HeroMap from './HeroMap';
import { mapAvailable, mapZones } from './heroMap';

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
  /** Zones for `LawnArt` on the plain ground, if any. Defaults to `map`. */
  lawn?: LawnArtZone[];
  /**
   * Zones for the map picture (PR 3), used when there is no photo. It takes
   * `photoHeight`. While it loads, offline, or with no token, the plain
   * ground with `LawnArt` stands in: a map failure is never an error screen.
   */
  map?: LawnArtZone[];
  /** Scrim over the map, when it differs from the photo's. Defaults to `scrim`. */
  mapScrim?: readonly ScrimStop[];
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
  map,
  mapScrim,
  artReserve = 200,
  children,
  testID,
  onHeight,
}: Props) {
  const insets = useSafeAreaInsets();
  const [failed, setFailed] = useState<string | null>(null);
  const uri = photoUri !== null && photoUri !== failed ? photoUri : null;
  // Keyed on content, not identity: callers build `map` each render, and the
  // map's shape should only be re-sent to the native source when it changes.
  const mapKey = map === undefined ? '' : JSON.stringify(map.map((z) => [z.id, z.vertices]));
  // `map` is read through `mapKey` on purpose (content, not identity).
  const drawable = useMemo(() => (map === undefined ? [] : mapZones(map)), [mapKey]);
  // The map keeps its height when it fails, so the layout does not jump.
  const wantsMap = uri === null && drawable.length > 0 && mapAvailable();
  const height = uri !== null || wantsMap ? photoHeight : plainHeight;
  const top = insets.top + WORDMARK_GAP;
  const artZones = lawn ?? drawable;
  // Text over the picture sits in the bottom `artReserve`; keep the lawn above it.
  const reserve = children !== undefined ? artReserve : 0;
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
          <MapPicture
            // A new map (or a remount after a photo fails) starts from loading.
            key={mapKey}
            zones={wantsMap ? drawable : null}
            artZones={artZones}
            artTop={top + WORDMARK_HEIGHT + 16}
            artHeight={Math.min(200, height - top - WORDMARK_HEIGHT - 16 - reserve - 16)}
            padTop={top + WORDMARK_HEIGHT + 24}
            padBottom={reserve + 24}
            ornamentTop={top + WORDMARK_HEIGHT + 8}
            scrim={mapScrim ?? scrim}
          />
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

type MapPictureProps = {
  /** Drawable zones for the map, or null for plain. */
  zones: LawnArtZone[] | null;
  artZones: LawnArtZone[];
  artTop: number;
  artHeight: number;
  padTop: number;
  padBottom: number;
  ornamentTop: number;
  scrim: readonly ScrimStop[];
};

/** Room for Mapbox's logo and (i) button, which keep their own taps. */
const ORNAMENT_ROW = 36;

/**
 * The map, or the plain ground with `LawnArt`. The art covers the map until
 * it has loaded, and stays when the map fails before that; a failed map is
 * tried again when the app comes back to the foreground (offline then back).
 * A tile error after the first load is left to Mapbox: the map stays.
 */
function MapPicture({
  zones,
  artZones,
  artTop,
  artHeight,
  padTop,
  padBottom,
  ornamentTop,
  scrim,
}: MapPictureProps) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const readyRef = useRef(false);
  useEffect(() => {
    if (!failed) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setFailed(false);
    });
    return () => sub.remove();
  }, [failed]);
  const onLoaded = useCallback(() => {
    readyRef.current = true;
    setReady(true);
  }, []);
  const onFailed = useCallback(() => {
    if (readyRef.current) return;
    if (__DEV__) console.warn('[home] hero map failed to load; plain instead');
    setFailed(true);
  }, []);
  const showMap = zones !== null && !failed;
  return (
    <>
      {showMap && (
        <HeroMap
          zones={zones}
          padTop={padTop}
          padBottom={padBottom}
          ornamentTop={ornamentTop}
          onLoaded={onLoaded}
          onFailed={onFailed}
        />
      )}
      {showMap && ready && (
        // The scrim must not take taps meant for the logo and (i) button.
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Scrim stops={scrim} />
        </View>
      )}
      {showMap && (
        // Below the ornament row, taps go to the hero (Mow detail), not the map.
        <View
          style={[styles.tapCatcher, { top: ornamentTop + ORNAMENT_ROW }]}
          testID="hero-map-tap-catcher"
        />
      )}
      {!(showMap && ready) && artZones.length > 0 && (
        <View style={styles.plain} pointerEvents="none">
          {artHeight > 0 && (
            <View style={[styles.art, { top: artTop }]} testID="hero-lawn-art">
              <LawnArt zones={artZones} height={artHeight} />
            </View>
          )}
        </View>
      )}
    </>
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
  plain: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.deepGreen,
  },
  tapCatcher: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  art: { position: 'absolute', left: 32, right: 32, alignItems: 'stretch', opacity: 0.9 },
});
