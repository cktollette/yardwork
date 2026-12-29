import Mapbox, { Camera, FillLayer, LineLayer, MapView, ShapeSource } from '@rnmapbox/maps';
import { memo, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import type { LawnArtZone } from '../lawn/lawnArtGeometry';
import { colors } from '../theme';
import { zonesBounds, zonesShape } from './heroMap';

const EDGE = 24;
const MAX_ZOOM = 19;
const FILL = { fillColor: colors.greenLight, fillOpacity: 0.16 };
const OUTLINE = { lineColor: colors.mapChrome, lineWidth: 2.5 };

type Props = {
  /** Drawable zones (from `mapZones`): the lawn, or only the ones a session covered. */
  zones: LawnArtZone[];
  /** Kept clear at the top (the wordmark) and bottom (text over the picture). */
  padTop: number;
  padBottom: number;
  /** Where Mapbox's logo and attribution sit: under the wordmark, above any text. */
  ornamentTop: number;
  onLoaded: () => void;
  onFailed: () => void;
};

/**
 * The hero's map (bold-home.md): Mapbox satellite, every gesture off, the
 * camera fitted to the zones, white outlines with a light green fill. One
 * `ShapeSource` with one id for all zones, never swapped (CLAUDE.md). The
 * logo and attribution stay visible and tappable (Mapbox's terms).
 */
function HeroMap({
  zones,
  padTop,
  padBottom,
  ornamentTop,
  onLoaded,
  onFailed,
}: Props) {
  const shape = useMemo(() => zonesShape(zones), [zones]);
  const bounds = useMemo(() => {
    const b = zonesBounds(zones);
    return b === null
      ? null
      : {
          ...b,
          paddingTop: padTop,
          paddingBottom: padBottom,
          paddingLeft: EDGE,
          paddingRight: EDGE,
        };
  }, [zones, padTop, padBottom]);
  const logo = useMemo(() => ({ top: ornamentTop, left: 8 }), [ornamentTop]);
  const attribution = useMemo(() => ({ top: ornamentTop, right: 8 }), [ornamentTop]);
  if (bounds === null) return null;
  return (
    <MapView
      style={StyleSheet.absoluteFill}
      styleURL={Mapbox.StyleURL.Satellite}
      scrollEnabled={false}
      zoomEnabled={false}
      pitchEnabled={false}
      rotateEnabled={false}
      compassEnabled={false}
      scaleBarEnabled={false}
      logoEnabled
      logoPosition={logo}
      attributionEnabled
      attributionPosition={attribution}
      onDidFinishLoadingMap={onLoaded}
      // v10: fires for any load error, also a single tile after the first
      // load; the caller only counts it before `onDidFinishLoadingMap`.
      onMapLoadingError={onFailed}
      testID="hero-map"
    >
      <Camera
        bounds={bounds}
        maxZoomLevel={MAX_ZOOM}
        animationDuration={0}
      />
      <ShapeSource id="hero-zones" shape={shape}>
        <FillLayer
          id="hero-zones-fill"
          style={FILL}
        />
        <LineLayer
          id="hero-zones-outline"
          style={OUTLINE}
        />
      </ShapeSource>
    </MapView>
  );
}

export default memo(HeroMap);
