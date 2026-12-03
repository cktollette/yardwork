import { StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, typography } from '../theme';

type Props = {
  /**
   * The pill labels, in display order: a mow's tools (Mow / Trim / Edge /
   * Blow) or a leaf cleanup's job and methods. See sessionBadgeLabels.
   */
  labels: string[];
};

/**
 * At-a-glance "what was done" indicators on a log card: one small pill per
 * label. Renders nothing when empty, so callers can drop it in unconditionally.
 * Token-styled.
 */
export default function ToolBadges({ labels }: Props) {
  if (labels.length === 0) return null;
  return (
    <View style={styles.row}>
      {labels.map((label) => (
        <View key={label} style={styles.badge}>
          <Text style={styles.label}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: {
    fontSize: typography.caption,
    color: colors.ink,
    fontWeight: '600',
  },
});
