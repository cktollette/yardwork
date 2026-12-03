import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { brandGradientEnd, brandGradientStart, colors } from '../theme';

type Props = {
  /** The streak number shown in the middle. */
  value: number;
  /** Outer diameter in points. */
  size: number;
  /** Ring thickness in points. */
  band: number;
  /**
   * Binary by design: `true` is a full gradient ring (the current week has a
   * mow), `false` an empty `track` ring. No partial arcs, no denominator.
   */
  full: boolean;
};

const GRADIENT_ID = 'streak-ring-gradient';

/**
 * The streak number inside a ring. A full ring is one of the few places the
 * brand gradient is allowed: it is a celebration, not a control.
 */
export default function StreakRing({ value, size, band, full }: Props) {
  const center = size / 2;
  const radius = (size - band) / 2;
  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityLabel={`${value} week streak`}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {full && (
          <Defs>
            {/* userSpaceOnUse so the sweep spans the ring left to right exactly. */}
            <LinearGradient
              id={GRADIENT_ID}
              x1={0}
              y1={0}
              x2={size}
              y2={0}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={brandGradientStart} />
              <Stop offset="1" stopColor={brandGradientEnd} />
            </LinearGradient>
          </Defs>
        )}
        <Circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={full ? `url(#${GRADIENT_ID})` : colors.track}
          strokeWidth={band}
        />
      </Svg>
      <View style={[styles.center, { paddingHorizontal: band + 4 }]} pointerEvents="none">
        <Text
          style={[styles.value, { fontSize: Math.round(size * 0.38) }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {value}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
});
