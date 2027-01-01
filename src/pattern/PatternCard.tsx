import { Pressable, StyleSheet, Text, View } from 'react-native';
import Card from '../components/Card';
import Chevron from '../components/Chevron';
import Eyebrow from '../components/Eyebrow';
import LawnArt from '../lawn/LawnArt';
import type { Zone } from '../mow/models';
import { colors, spacing, typography } from '../theme';
import { headingName, patternLabel, planSubtitle, type MowPattern, type PatternHeading } from './pattern';

const ART_HEIGHT = 120;

type Props = {
  zones: Zone[];
  plan: MowPattern;
  /** The newest mow's pattern heading, or null when no mow has one. */
  lastHeading: PatternHeading | null;
  onOpen: () => void;
};

/**
 * The Pattern card on the Lawn tab (pattern-planner.md section 3): the lawn drawn with the
 * planned pattern, the plan, and why. The caller shows it only when a zone can be drawn.
 * The whole card is one button that opens the planner.
 */
export default function PatternCard({ zones, plan, lastHeading, onOpen }: Props) {
  const label = patternLabel(plan);
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`Pattern planner, next: ${plan.kind} ${headingName(plan.heading)}`}
      style={({ pressed }) => pressed && styles.pressed}
      testID="pattern-card"
    >
      <Card>
        <View style={styles.top}>
          <Eyebrow>NEXT MOW</Eyebrow>
          <Chevron />
        </View>
        <View style={styles.panel}>
          <LawnArt zones={zones} height={ART_HEIGHT} pattern={plan} />
        </View>
        <Text style={styles.plan}>{label}</Text>
        <Text style={styles.subtitle}>{planSubtitle(plan, lastHeading)}</Text>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  panel: {
    marginTop: spacing.md,
    height: ART_HEIGHT,
    borderRadius: 8, // the spec's panel radius, between radii.sm and radii.md
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  plan: {
    marginTop: spacing.md,
    fontSize: typography.patternPlan,
    fontWeight: '600',
    color: colors.ink,
  },
  subtitle: {
    marginTop: 2,
    fontSize: typography.bodySmall,
    color: colors.textSecondary,
  },
});
