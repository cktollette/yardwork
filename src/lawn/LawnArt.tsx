import { useId, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Line, Path } from 'react-native-svg';
import { colors, radii, typography } from '../theme';
import {
  fitBoxToView,
  layoutLawnArt,
  shapeCenter,
  stripeLines,
  type LawnArtZone,
} from './lawnArtGeometry';

type Props = {
  /** The zones to draw, from their stored vertices. */
  zones: LawnArtZone[];
  /** Height of the art in points. It fills the width it is given. */
  height: number;
  /**
   * Put a white name tag at the middle of each zone that has a `name` (the
   * Lawn tab's hero). Off by default: Mow detail draws the art bare.
   */
  showNames?: boolean;
  accessibilityLabel?: string;
};

/**
 * The box the art is laid out in. The Svg scales this box uniformly into
 * whatever width it gets (`viewBox` with the default "meet"), so the lawn is
 * never distorted and no measuring pass is needed.
 */
const BOX_WIDTH = 320;
const PADDING = 12;
const STRIPE_BAND = 9;
const OUTLINE = 2;
/** The box a tag is centered in; a longer name is cut with an ellipsis. */
const TAG_SLOT_WIDTH = 132;
const TAG_SLOT_HEIGHT = 24;

/**
 * The signature visual: the user's zones filled with 45 degree mowing stripes
 * (`stripeLight` base, `greenLight` bands) inside a 2 px `primary` outline.
 * Renders nothing when no zone can be drawn; the caller decides the fallback.
 *
 * Name tags are views laid over the Svg, not Svg text, so they are measured
 * and centered by the layout engine. They need the art's real width to find
 * each zone, so they appear once the frame has been laid out.
 */
export default function LawnArt({ zones, height, showNames = false, accessibilityLabel }: Props) {
  // Clip ids are global to the document: keep two LawnArts from colliding.
  const clipPrefix = `lawn-art-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [frameWidth, setFrameWidth] = useState<number | null>(null);
  const shapes = layoutLawnArt(zones, BOX_WIDTH, height, PADDING);
  if (shapes.length === 0) return null;
  const stripes = stripeLines(BOX_WIDTH, height, STRIPE_BAND);

  const names = new Map(zones.map((zone) => [zone.id, zone.name?.trim() ?? '']));
  const fit = frameWidth !== null ? fitBoxToView(BOX_WIDTH, height, frameWidth) : null;
  const tags =
    showNames && fit !== null
      ? shapes
          .map((shape) => ({ id: shape.id, name: names.get(shape.id) ?? '', at: shapeCenter(shape) }))
          .filter((tag) => tag.name.length > 0)
      : [];

  return (
    <View
      style={[styles.frame, { height }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? 'Your lawn'}
      testID="lawn-art"
      onLayout={showNames ? (e) => setFrameWidth(e.nativeEvent.layout.width) : undefined}
    >
      <Svg width="100%" height={height} viewBox={`0 0 ${BOX_WIDTH} ${height}`}>
        <Defs>
          {shapes.map((shape, i) => (
            <ClipPath key={shape.id} id={`${clipPrefix}-${i}`}>
              <Path d={shape.d} />
            </ClipPath>
          ))}
        </Defs>
        {shapes.map((shape, i) => (
          <G key={shape.id} testID="lawn-art-zone">
            <Path d={shape.d} fill={colors.stripeLight} />
            <G clipPath={`url(#${clipPrefix}-${i})`}>
              {stripes.map((line) => (
                <Line
                  key={line.x1}
                  x1={line.x1}
                  y1={line.y1}
                  x2={line.x2}
                  y2={line.y2}
                  stroke={colors.greenLight}
                  strokeWidth={STRIPE_BAND}
                />
              ))}
            </G>
            <Path
              d={shape.d}
              fill="none"
              stroke={colors.primary}
              strokeWidth={OUTLINE}
              strokeLinejoin="round"
            />
          </G>
        ))}
      </Svg>
      {fit !== null &&
        tags.map((tag) => (
          <View
            key={tag.id}
            pointerEvents="none"
            style={[
              styles.tagSlot,
              {
                left: tag.at.x * fit.scale + fit.offsetX - TAG_SLOT_WIDTH / 2,
                top: tag.at.y * fit.scale + fit.offsetY - TAG_SLOT_HEIGHT / 2,
              },
            ]}
          >
            <View style={styles.tag}>
              <Text style={styles.tagText} numberOfLines={1} testID="lawn-art-tag">
                {tag.name}
              </Text>
            </View>
          </View>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { alignSelf: 'stretch' },
  tagSlot: {
    position: 'absolute',
    width: TAG_SLOT_WIDTH,
    height: TAG_SLOT_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tag: {
    maxWidth: TAG_SLOT_WIDTH,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  tagText: {
    fontSize: typography.micro,
    fontWeight: '600',
    color: colors.ink,
  },
});
