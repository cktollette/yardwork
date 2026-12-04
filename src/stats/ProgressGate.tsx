import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../theme';

type Props = {
  /** How far along the user is. Clamped to 0..total. */
  done: number;
  /** The threshold that unlocks the stat; one segment each. */
  total: number;
  /** Progress in words, beside the bar, e.g. "1 of 3 mows". */
  label: string;
  /** What to do and what it unlocks. */
  hint: string;
};

/**
 * A locked stat: a segmented progress bar, where the user stands, and what
 * unlocks it. A gated stat always renders this, never a null or a bare dash.
 */
export default function ProgressGate({ done, total, label, hint }: Props) {
  const filled = Math.max(0, Math.min(total, Math.floor(done)));
  return (
    <View style={styles.gate} testID="progress-gate">
      <View
        style={styles.progress}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: total, now: filled }}
      >
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            testID={i < filled ? 'gate-segment-filled' : 'gate-segment'}
            style={[styles.segment, i < filled && styles.segmentFilled]}
          />
        ))}
        <Text style={styles.label}>{label}</Text>
      </View>
      <Text style={styles.hint}>{hint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gate: { gap: spacing.md },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  segment: {
    width: 40,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.track,
  },
  segmentFilled: { backgroundColor: colors.primary },
  label: {
    marginLeft: 6,
    flexShrink: 1,
    fontSize: typography.caption,
    fontWeight: '500',
    color: colors.ink,
  },
  hint: {
    fontSize: typography.bodySmall,
    lineHeight: 20,
    color: colors.textSecondary,
  },
});
