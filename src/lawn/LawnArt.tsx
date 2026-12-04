import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Line, Path } from 'react-native-svg';
import { colors } from '../theme';
import { layoutLawnArt, stripeLines, type LawnArtZone } from './lawnArtGeometry';

type Props = {
  /** The zones to draw, from their stored vertices. */
  zones: LawnArtZone[];
  /** Height of the art in points. It fills the width it is given. */
  height: number;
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

/**
 * The signature visual: the user's zones filled with 45 degree mowing stripes
 * (`stripeLight` base, `greenLight` bands) inside a 2 px `primary` outline.
 * Renders nothing when no zone can be drawn; the caller decides the fallback.
 */
export default function LawnArt({ zones, height, accessibilityLabel }: Props) {
  // Clip ids are global to the document: keep two LawnArts from colliding.
  const clipPrefix = `lawn-art-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const shapes = layoutLawnArt(zones, BOX_WIDTH, height, PADDING);
  if (shapes.length === 0) return null;
  const stripes = stripeLines(BOX_WIDTH, height, STRIPE_BAND);

  return (
    <View
      style={[styles.frame, { height }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? 'Your lawn'}
      testID="lawn-art"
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
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { alignSelf: 'stretch' },
});
