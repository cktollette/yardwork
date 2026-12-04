import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../theme';
import Chevron from './Chevron';

type Props = {
  title: string;
  /** The live line under the title. Never empty: pass the row's empty-state copy. */
  subtitle: string;
  onPress: () => void;
  /** Draw a hairline above the row: every row in a list card but the first. */
  divided?: boolean;
};

/**
 * A tappable row inside a white card: semibold title, one live subtitle, and a
 * trailing chevron. Used for Profile's list and feedback cards and the Lawn
 * tab's garage row. The card supplies the horizontal padding.
 */
export default function ListRow({ title, subtitle, onPress, divided = false }: Props) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={subtitle}
      style={({ pressed }) => [styles.row, divided && styles.divided, pressed && styles.pressed]}
    >
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      <Chevron />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 14,
  },
  divided: {
    borderTopWidth: 1,
    borderTopColor: colors.hairlineOnSurface,
  },
  pressed: { opacity: 0.7 },
  text: { flex: 1, gap: 2 },
  title: { fontSize: typography.body, fontWeight: '600', color: colors.ink },
  subtitle: { fontSize: typography.bodySmall, color: colors.textSecondary },
});
