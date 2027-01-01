import { useId, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Line, Path } from 'react-native-svg';
import { colors, radii, typography } from '../theme';
import { headingName, type MowPattern } from '../pattern/pattern';
import {
  fitBoxToView,
  layoutLawnArt,
  patternPasses,
  placeTags,
  shapeArea,
  stripeLines,
  tagAnchor,
  type LawnArtZone,
} from './lawnArtGeometry';

type Props = {
  /** The zones to draw, from their stored vertices. */
  zones: LawnArtZone[];
  /** Height of the art in points. It fills the width it is given. */
  height: number;
  /**
   * Put a white name tag on each zone that has a `name` (the Lawn tab's
   * hero), at the widest part of the zone, kept inside the panel, largest zone
   * first; a tag that would overlap another is left off. Off by default: Mow detail draws the art bare.
   */
  showNames?: boolean;
  accessibilityLabel?: string;
  /**
   * Draw this mowing pattern (D-139) instead of the default 45 degree stripes. Without it the
   * art is exactly as before, so a screen changes only when it passes a pattern.
   */
  pattern?: MowPattern;
};

/** Each pass of a two-pass pattern is drawn at this opacity, so crossings read darker. */
export const TWO_PASS_OPACITY = 0.5;

/**
 * The box the art is laid out in. The Svg scales this box uniformly into
 * whatever width it gets (`viewBox` with the default "meet"), so the lawn is
 * never distorted and no measuring pass is needed.
 */
const BOX_WIDTH = 320;
const PADDING = 12;
const STRIPE_BAND = 9;
const OUTLINE = 2;
/** A longer name is cut with an ellipsis at this width. */
const TAG_MAX_WIDTH = 132;
const TAG_PAD_X = 9;
const TAG_PAD_Y = 3;
/** One line of 11 pt text plus the vertical padding. */
const TAG_HEIGHT = 20;
/** Average advance of an 11 pt semibold character, for placing a tag before it is drawn. */
const TAG_CHAR_WIDTH = 7.5;
/** Every tag sits at least this far inside the panel. */
const TAG_MARGIN = 6;

/**
 * A tag's width for placement. Placement needs every box before any is drawn,
 * so it is estimated from the name (7.5 per character, about a capital at 11
 * semibold) and capped at 132. The drawn pill is capped at the same width, so
 * a name the estimate undercounts is cut inside its placed box, never spilling
 * past the clamp or into another tag.
 */
export function estimateTagWidth(name: string): number {
  return Math.min(TAG_MAX_WIDTH, Math.ceil(2 * TAG_PAD_X + name.length * TAG_CHAR_WIDTH));
}

/**
 * The signature visual: the user's zones filled with 45 degree mowing stripes
 * (`stripeLight` base, `greenLight` bands) inside a 2 px `primary` outline.
 * Renders nothing when no zone can be drawn; the caller decides the fallback.
 *
 * Name tags are views laid over the Svg, not Svg text, so they are measured
 * and centered by the layout engine. They need the art's real width to find
 * each zone, so they appear once the frame has been laid out.
 */
export default function LawnArt({
  zones,
  height,
  showNames = false,
  accessibilityLabel,
  pattern,
}: Props) {
  // Clip ids are global to the document: keep two LawnArts from colliding.
  const clipPrefix = `lawn-art-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [frameWidth, setFrameWidth] = useState<number | null>(null);
  const shapes = layoutLawnArt(zones, BOX_WIDTH, height, PADDING);
  if (shapes.length === 0) return null;
  // One pass, or two at half opacity each: light-light, dark-dark and two mixed tones,
  // which is how a real two-pass lawn reads.
  const passes = pattern
    ? patternPasses(pattern, BOX_WIDTH, height, STRIPE_BAND)
    : [{ angle: 45, lines: stripeLines(BOX_WIDTH, height, STRIPE_BAND) }];
  const passOpacity = passes.length > 1 ? TWO_PASS_OPACITY : 1;
  const baseLabel = accessibilityLabel ?? 'Your lawn';
  const label = pattern
    ? `${baseLabel}, ${pattern.kind}, ${headingName(pattern.heading)}`
    : baseLabel;

  const names = new Map(zones.map((zone) => [zone.id, zone.name?.trim() ?? '']));
  const fit = frameWidth !== null ? fitBoxToView(BOX_WIDTH, height, frameWidth) : null;
  const tags =
    showNames && fit !== null && frameWidth !== null
      ? placeTags(
          shapes
            .map((shape) => {
              const name = names.get(shape.id) ?? '';
              const anchor = tagAnchor(shape);
              return {
                id: shape.id,
                name,
                at: {
                  x: anchor.x * fit.scale + fit.offsetX,
                  y: anchor.y * fit.scale + fit.offsetY,
                },
                area: shapeArea(shape),
                width: estimateTagWidth(name),
                height: TAG_HEIGHT,
              };
            })
            .filter((tag) => tag.name.length > 0),
          frameWidth,
          height,
          TAG_MARGIN,
        ).map((box) => ({ ...box, name: names.get(box.id) ?? '' }))
      : [];

  return (
    <View
      style={[styles.frame, { height }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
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
              {passes.map((pass) => (
                <G key={pass.angle} opacity={passOpacity} testID="lawn-art-pass">
                  {pass.lines.map((line, n) => (
                    <Line
                      key={n}
                      x1={line.x1}
                      y1={line.y1}
                      x2={line.x2}
                      y2={line.y2}
                      stroke={colors.greenLight}
                      strokeWidth={STRIPE_BAND}
                    />
                  ))}
                </G>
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
      {tags.map((tag) => (
        <View
          key={tag.id}
          pointerEvents="none"
          style={[
            styles.tagSlot,
            { left: tag.left, top: tag.top, width: tag.width, height: tag.height },
          ]}
        >
          <View style={[styles.tag, { maxWidth: tag.width }]}>
            {/* Fixed size: placement assumes an unscaled 20 tall tag, and the
                name is also on the zone's card below, which does scale. */}
            <Text
              style={styles.tagText}
              numberOfLines={1}
              allowFontScaling={false}
              testID="lawn-art-tag"
            >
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  tag: {
    maxWidth: TAG_MAX_WIDTH,
    paddingHorizontal: TAG_PAD_X,
    paddingVertical: TAG_PAD_Y,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  tagText: {
    fontSize: typography.micro,
    fontWeight: '600',
    color: colors.ink,
  },
});
