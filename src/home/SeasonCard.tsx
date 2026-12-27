import { Pressable, StyleSheet, Text, View } from 'react-native';
import DisplayText from '../components/DisplayText';
import { colors, spacing, typography } from '../theme';
import { HomeCard, HomeCardLabel } from './HomeCard';
import type { SeasonCardModel } from './seasonCard';

const BARS_HEIGHT = 96;
const BAR_SLANT = '-11deg';

/**
 * The Season card (bold-home.md): `deepGreen` ground, the year's mow count,
 * its hours, and one slanted bar per mow. The bars are decorative: their
 * numbers are in the text. Opens Statistics.
 */
export default function SeasonCard({
  model,
  onOpen,
}: {
  model: SeasonCardModel;
  onOpen: () => void;
}) {
  const last = model.bars.length - 1;
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${model.title}. ${model.count} ${model.unit}, ${model.hours.value} ${model.hours.label}`}
      accessibilityHint="Opens statistics"
      testID="season-card"
      style={({ pressed }) => pressed && styles.pressed}
    >
      <HomeCard style={styles.card}>
        <HomeCardLabel color={colors.onPhotoSecondary}>{model.title}</HomeCardLabel>
        <View style={styles.numbers}>
          <View style={styles.countRow}>
            <DisplayText size={typography.cardDisplay} color={colors.onPhoto}>
              {model.count}
            </DisplayText>
            <Text style={styles.unit}>{model.unit}</Text>
          </View>
          <View style={styles.hours}>
            <Text style={styles.hoursValue}>{model.hours.value}</Text>
            <Text style={styles.hoursLabel}>{model.hours.label}</Text>
          </View>
        </View>
        <View
          style={styles.bars}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {model.bars.map((fraction, i) => (
            <View
              key={i}
              testID={i === last ? 'season-bar-latest' : 'season-bar'}
              style={[
                styles.bar,
                {
                  height: Math.round(BARS_HEIGHT * fraction),
                  backgroundColor:
                    i === last
                      ? colors.seasonBarLatest
                      : i % 2 === 0
                        ? colors.seasonBar
                        : colors.seasonBarAlt,
                },
              ]}
            />
          ))}
        </View>
        {model.trimmedLabel !== null && (
          <Text style={styles.trimmed}>{model.trimmedLabel}</Text>
        )}
      </HomeCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.deepGreen },
  numbers: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: spacing.xs,
  },
  countRow: { flexDirection: 'row', alignItems: 'baseline' },
  unit: {
    marginLeft: spacing.xs,
    fontSize: typography.cardDisplayUnit,
    fontWeight: '600',
    color: colors.onPhoto,
  },
  hours: { alignItems: 'flex-end', paddingBottom: spacing.sm },
  hoursValue: { fontSize: typography.title, fontWeight: '700', color: colors.onPhoto },
  hoursLabel: { fontSize: typography.caption, color: colors.onPhotoSecondary },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: BARS_HEIGHT,
    marginTop: spacing.md,
    gap: 4,
  },
  bar: { flex: 1, borderRadius: 2, transform: [{ skewX: BAR_SLANT }] },
  trimmed: { marginTop: spacing.sm, fontSize: typography.caption, color: colors.onPhotoSecondary },
  pressed: { opacity: 0.85 },
});
