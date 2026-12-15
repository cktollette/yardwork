import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import Card from '../components/Card';
import Eyebrow from '../components/Eyebrow';
import ProgressGate from '../stats/ProgressGate';
import { colors, spacing, typography } from '../theme';
import { GROWTH_INFO_BODY, GROWTH_INFO_TITLE, type GrowthCardModel } from './growthCardModel';

type Props = {
  model: GrowthCardModel;
  onOpenLawn: () => void;
  onDrawLawn: () => void;
  onRetry: () => void;
};

const INFO_SIZE = 18;
const BAR_HEIGHT = 6;

/**
 * Home's GRASS GROWTH card (D-115, docs/design/grass-growth.md, section 3):
 * growing days since the last mow, a bar against the user's usual, and when
 * the next mow is due. Presentation only; `growthCardModel` decides every
 * state. The card itself is not a button: only the links, the info glyph, and
 * Try again are.
 */
export default function GrassGrowthCard({ model, onOpenLawn, onDrawLawn, onRetry }: Props) {
  const { since, count, countMuted, meter, status } = model;
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Eyebrow>GRASS GROWTH</Eyebrow>
        {since !== null && <Text style={styles.since}>{since}</Text>}
      </View>

      {count !== null && (
        <View style={styles.countRow}>
          <Text style={[styles.count, countMuted && styles.countMuted]}>{count}</Text>
          <Text style={styles.countUnit}>growing days</Text>
          <Pressable
            onPress={() => Alert.alert(GROWTH_INFO_TITLE, GROWTH_INFO_BODY)}
            accessibilityRole="button"
            accessibilityLabel="About growing days"
            hitSlop={12}
            style={({ pressed }) => [styles.info, pressed && styles.pressed]}
          >
            <Text style={styles.infoGlyph}>i</Text>
          </Pressable>
        </View>
      )}

      {meter?.kind === 'bar' && (
        <View
          style={styles.track}
          testID="growth-bar"
          accessible
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(meter.fraction * 100) }}
        >
          <View style={[styles.fill, { width: `${Math.round(meter.fraction * 100)}%` }]} />
        </View>
      )}
      {meter?.kind === 'gate' && status?.kind === 'text' ? (
        <View style={styles.gate}>
          <ProgressGate done={meter.done} total={3} label={`${meter.done} of 3`} hint={status.text} />
        </View>
      ) : (
        status !== null && (
          <StatusLine
            status={status}
            onOpenLawn={onOpenLawn}
            onDrawLawn={onDrawLawn}
            onRetry={onRetry}
          />
        )
      )}
    </Card>
  );
}

function StatusLine({
  status,
  onOpenLawn,
  onDrawLawn,
  onRetry,
}: {
  status: NonNullable<GrowthCardModel['status']>;
} & Omit<Props, 'model'>) {
  if (status.kind === 'text') {
    return (
      <Text style={[styles.status, status.tone === 'primary' && styles.statusPrimary]}>
        {status.text}
      </Text>
    );
  }
  if (status.kind === 'link') {
    return (
      <Pressable
        onPress={status.to === 'lawn' ? onOpenLawn : onDrawLawn}
        accessibilityRole="link"
        hitSlop={8}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Text style={[styles.status, styles.statusPrimary]}>{status.text}</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.retryRow}>
      <Text style={styles.status}>{status.text}</Text>
      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel="Try again"
        hitSlop={8}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Text style={[styles.status, styles.statusPrimary]}>Try again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  // Home's content gap puts 16 above; ALL TIME's own top margin is taken back
  // so the card sits 16 above that eyebrow (spec section 3).
  card: { marginBottom: -spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  since: { fontSize: typography.caption, color: colors.textSecondary },
  countRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  count: { fontSize: typography.statValue, fontWeight: '600', color: colors.ink },
  countMuted: { color: colors.textMuted },
  countUnit: { fontSize: typography.bodySmall, color: colors.textSecondary },
  info: {
    width: INFO_SIZE,
    height: INFO_SIZE,
    borderRadius: INFO_SIZE / 2,
    borderWidth: 1,
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  infoGlyph: {
    fontSize: typography.footnote,
    lineHeight: typography.footnote + 2,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  track: {
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    backgroundColor: colors.track,
    overflow: 'hidden',
    marginTop: spacing.md,
  },
  fill: { height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2, backgroundColor: colors.primary },
  status: {
    fontSize: typography.bodySmall,
    fontWeight: '500',
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  statusPrimary: { color: colors.primary },
  gate: { marginTop: spacing.md },
  retryRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md },
  pressed: { opacity: 0.7 },
});
