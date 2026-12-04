import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '../theme';
import { layoutLawnArt, type LawnArtZone } from './lawnArtGeometry';

type Props = {
  /** The user's zones, from their stored vertices. */
  zones: LawnArtZone[];
  /** Diameter of the circle in points. */
  size?: number;
};

/** Room between the circle's edge and the outline, as a share of the diameter. */
const INSET_RATIO = 0.22;

/**
 * Profile's identity mark: a white circle holding the flat outline of the
 * user's lawn (`lawnFill` with a `primary` edge), every zone at one scale and
 * in its real position. With no lawn drawn it is a plain white circle.
 * Decorative: the name beside it is what a screen reader should read.
 */
export default function LawnAvatar({ zones, size = 64 }: Props) {
  const shapes = layoutLawnArt(zones, size, size, size * INSET_RATIO);
  return (
    <View
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="lawn-avatar"
    >
      {shapes.length > 0 && (
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {shapes.map((shape) => (
            <Path
              key={shape.id}
              testID="lawn-avatar-zone"
              d={shape.d}
              fill={colors.lawnFill}
              stroke={colors.primary}
              strokeWidth={1}
              strokeLinejoin="round"
            />
          ))}
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
});
