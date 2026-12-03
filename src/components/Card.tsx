import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii } from '../theme';

type Props = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Card padding from the redesign spec (between `spacing.lg` and `spacing.xl`). */
export const CARD_PADDING = 20;

/**
 * A white `surface` plane on the grey ground. It separates by value alone: no
 * border, no shadow. Pass `style` to override or extend (e.g. gap, margin).
 */
export default function Card({ children, style }: Props) {
  return <View style={[styles.card, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: CARD_PADDING,
  },
});
