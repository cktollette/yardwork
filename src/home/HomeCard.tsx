import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { colors, typography } from '../theme';

/** Home's card (bold-home.md): `surface`, radius 16, padding 18, no border or shadow. */
export const HOME_CARD_RADIUS = 16;
export const HOME_CARD_PADDING = 18;

export function HomeCard({
  children,
  style,
  testID,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <View testID={testID} style={[styles.card, style]}>
      {children}
    </View>
  );
}

/** The sentence-case label on a Home card: 14 medium. Home has no uppercase eyebrows. */
export function HomeCardLabel({
  children,
  color = colors.textSecondary,
  style,
}: {
  children: string;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  return <Text style={[styles.label, { color }, style]}>{children}</Text>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: HOME_CARD_RADIUS,
    padding: HOME_CARD_PADDING,
  },
  label: { fontSize: typography.homeLabel, fontWeight: '500' },
});
