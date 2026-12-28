import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import DisplayText from '../components/DisplayText';
import { HomeCard, HomeCardLabel } from '../home/HomeCard';
import ProgressGate from '../stats/ProgressGate';
import { colors, spacing, typography } from '../theme';
import {
  GROWTH_INFO_BODY,
  GROWTH_INFO_TITLE,
  type GrowthCardModel,
  type GrowthCurve,
} from './growthCardModel';
import { CURVE_DOT_RADIUS, CURVE_HEIGHT, curveGeometry } from './growthCurve';

type Props = {
  model: GrowthCardModel;
  onOpenLawn: () => void;
  onDrawLawn: () => void;
  onRetry: () => void;
};

const INFO_SIZE = 18;
const BAR_HEIGHT = 6;

/**
 * Home's Grass growth card (D-115, grass-growth.md; layout from bold-home.md,
 * D-131). With a due answer: `Next mow`, the day, your usual, and the curve.
 * Dormant: `Dormant` and the count. Every other state keeps grass-growth.md's
 * strings. Presentation only; `growthCardModel` decides every state. The card
 * itself is not a button: only the links, the info glyph, and Try again are.
 */
export default function GrassGrowthCard({ model, onOpenLawn, onDrawLawn, onRetry }: Props) {
  if (model.next !== null) return <NextMow model={model} next={model.next} />;
  if (model.dormant) return <Dormant model={model} />;
  return <Fallback model={model} onOpenLawn={onOpenLawn} onDrawLawn={onDrawLawn} onRetry={onRetry} />;
}

function InfoButton() {
  return (
    <Pressable
      onPress={() => Alert.alert(GROWTH_INFO_TITLE, GROWTH_INFO_BODY)}
      accessibilityRole="button"
      accessibilityLabel="About growing days"
      hitSlop={12}
      style={({ pressed }) => [styles.info, pressed && styles.pressed]}
    >
      <Text style={styles.infoGlyph}>i</Text>
    </Pressable>
  );
}

/** The label row: the label is read inside the card's summary, so it is hidden here. */
function LabelRow({ label, info }: { label: string; info: boolean }) {
  return (
    <View style={styles.labelRow}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <HomeCardLabel>{label}</HomeCardLabel>
      </View>
      {info && <InfoButton />}
    </View>
  );
}

function NextMow({
  model,
  next,
}: {
  model: GrowthCardModel;
  next: NonNullable<GrowthCardModel['next']>;
}) {
  const summary = [`Next mow ${next.word}`, next.line, `Your usual ${next.usual} growing days`]
    .concat(model.updated !== null ? [model.updated] : [])
    .join('. ');
  const word = model.curve === null ? typography.cardWordSmall : typography.cardWord;
  return (
    <HomeCard testID="grass-growth-card">
      <LabelRow label="Next mow" info />
      <View accessible accessibilityLabel={summary}>
        <View style={styles.top}>
          <View style={styles.word}>
            <DisplayText size={word}>{next.word}</DisplayText>
          </View>
          <View style={styles.right}>
            <Text style={styles.rightLabel}>Your usual</Text>
            <Text style={styles.rightValue}>{`${next.usual} growing days`}</Text>
          </View>
        </View>
        {model.curve !== null && <Curve curve={model.curve} />}
        <Text style={styles.line}>{next.line}</Text>
        {model.updated !== null && <Text style={styles.status}>{model.updated}</Text>}
      </View>
    </HomeCard>
  );
}

function Curve({ curve }: { curve: GrowthCurve }) {
  const [width, setWidth] = useState(0);
  const geo = width > 0 ? curveGeometry(curve, width, CURVE_HEIGHT) : null;
  return (
    <View style={styles.curveBlock}>
      <View
        testID="growth-curve"
        style={styles.curve}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      >
        {geo !== null && (
          <Svg width={width} height={CURVE_HEIGHT}>
            <Path d={geo.area} fill={colors.growthArea} />
            <Line
              x1={0}
              x2={width}
              y1={geo.usualY}
              y2={geo.usualY}
              stroke={colors.growthUsual}
              strokeWidth={1}
              strokeDasharray="4 4"
            />
            <Path d={geo.solid} stroke={colors.primary} strokeWidth={2.5} fill="none" />
            {geo.forecast !== null && (
              <Path
                d={geo.forecast}
                stroke={colors.primary}
                strokeWidth={2.5}
                strokeDasharray="0.1 6"
                strokeLinecap="round"
                fill="none"
              />
            )}
            <Circle
              cx={geo.today.x}
              cy={geo.today.y}
              r={CURVE_DOT_RADIUS - 1}
              fill={colors.surface}
              stroke={colors.primary}
              strokeWidth={2}
            />
            {geo.meet !== null && (
              <Circle cx={geo.meet.x} cy={geo.meet.y} r={CURVE_DOT_RADIUS} fill={colors.primary} />
            )}
          </Svg>
        )}
      </View>
      <View style={styles.curveLabels}>
        <Text style={styles.curveLabel}>{curve.startLabel}</Text>
        <Text style={styles.curveLabel}>{curve.endLabel}</Text>
      </View>
    </View>
  );
}

function Dormant({ model }: { model: GrowthCardModel }) {
  // Dormant always comes with a count and a since (growthCardModel).
  const line = [model.count, 'growing days', model.since].filter((x) => x !== null).join(' ');
  const summary = ['Grass growth', 'Dormant', line]
    .concat(model.updated !== null ? [model.updated] : [])
    .join('. ');
  return (
    <HomeCard testID="grass-growth-card">
      <LabelRow label="Grass growth" info />
      <View accessible accessibilityLabel={summary}>
        <View style={styles.dormantWord}>
          <DisplayText size={typography.cardWordSmall}>Dormant</DisplayText>
        </View>
        <Text style={styles.line}>{line}</Text>
        {model.updated !== null && <Text style={styles.status}>{model.updated}</Text>}
      </View>
    </HomeCard>
  );
}

/** Learning, loading, no weather, no grass type: grass-growth.md's strings, new card. */
function Fallback({ model, onOpenLawn, onDrawLawn, onRetry }: Props) {
  const { since, count, countMuted, meter, status } = model;
  return (
    <HomeCard testID="grass-growth-card">
      <View style={styles.labelRow}>
        <HomeCardLabel>Grass growth</HomeCardLabel>
        {since !== null && <Text style={styles.since}>{since}</Text>}
      </View>

      {count !== null && (
        <View style={styles.countRow}>
          <DisplayText
            size={typography.cardDisplay}
            color={countMuted ? colors.textMuted : colors.ink}
          >
            {count}
          </DisplayText>
          <Text style={styles.countUnit}>growing days</Text>
          <InfoButton />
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
    </HomeCard>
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
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  since: { fontSize: typography.caption, color: colors.textSecondary },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: spacing.xs,
  },
  word: { flexShrink: 1, marginRight: spacing.md },
  right: { alignItems: 'flex-end', paddingBottom: spacing.sm },
  rightLabel: { fontSize: typography.caption, color: colors.textSecondary },
  rightValue: { marginTop: 2, fontSize: typography.bodySmall, fontWeight: '600', color: colors.ink },
  curveBlock: { marginTop: spacing.md },
  curve: { height: CURVE_HEIGHT },
  curveLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs },
  curveLabel: { fontSize: typography.caption, color: colors.textSecondary },
  dormantWord: { marginTop: spacing.xs },
  line: { marginTop: spacing.xs, fontSize: typography.bodySmall, color: colors.textSecondary },
  countRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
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
