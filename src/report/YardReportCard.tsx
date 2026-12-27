import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Button from '../components/Button';
import { HomeCard, HomeCardLabel } from '../home/HomeCard';
import { colors, spacing, typography } from '../theme';

type Props = {
  /** `November report`: sentence case, Home has no uppercase eyebrows (D-131). */
  label: string;
  /** `6 mows - every 5 days`. */
  headline: string;
  /** The first line that applies (cardLine). */
  line: string;
  onOpen: () => void;
  onDismiss: () => void;
};

/** The drawn close glyph, 18 pt. Decorative: the button carries the label. */
function CloseGlyph() {
  return (
    <Svg
      width={18}
      height={18}
      viewBox="0 0 18 18"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path
        d="M4 4l10 10M14 4L4 14"
        fill="none"
        stroke={colors.textMuted}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/**
 * The Monthly Yard Report card on Home (yard-report.md section 4): from the
 * 1st to the 10th, under the buttons, until dismissed. Only the close button
 * and `See your report` are buttons.
 */
export default function YardReportCard({ label, headline, line, onOpen, onDismiss }: Props) {
  return (
    <View testID="yard-report-card">
      <HomeCard>
        <View style={styles.top}>
          <HomeCardLabel>{label}</HomeCardLabel>
          <Pressable
            onPress={onDismiss}
            accessibilityRole="button"
            accessibilityLabel="Dismiss report"
            hitSlop={13}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}
          >
            <CloseGlyph />
          </Pressable>
        </View>
        <Text style={styles.headline}>{headline}</Text>
        <Text style={styles.line}>{line}</Text>
        <View style={styles.action}>
          <Button label="See your report" variant="secondary" fullWidth onPress={onOpen} />
        </View>
      </HomeCard>
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // 18 glyph + 13 slop each side = a 44 pt target.
  close: { width: 18, height: 18 },
  headline: {
    marginTop: spacing.md,
    fontSize: typography.statValue,
    fontWeight: '600',
    color: colors.ink,
  },
  line: {
    marginTop: spacing.xs,
    fontSize: typography.bodySmall,
    color: colors.textSecondary,
  },
  action: { marginTop: spacing.lg },
  pressed: { opacity: 0.7 },
});
