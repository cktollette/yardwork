import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, typography } from '../theme';

export type PillTone = 'neutral' | 'positive';

type Props = {
  label: string;
  /** `neutral`: outline edge, ink text. `positive`: primary edge and text. */
  tone?: PillTone;
  style?: StyleProp<ViewStyle>;
};

/**
 * Outline pill. It carries information and is never a control (filled pills
 * mean "chosen"; that is the selectable Chip's job).
 */
export default function Pill({ label, tone = 'neutral', style }: Props) {
  const positive = tone === 'positive';
  return (
    <View style={[styles.pill, positive && styles.pillPositive, style]}>
      <Text style={[styles.label, positive && styles.labelPositive]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.outline,
  },
  pillPositive: { borderColor: colors.primary },
  label: {
    fontSize: typography.footnote,
    fontWeight: '500',
    color: colors.ink,
  },
  labelPositive: { color: colors.primary },
});
