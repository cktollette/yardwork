import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';
import { colors, typography } from '../theme';

type Props = {
  children: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
};

/** Small uppercase label that names a card or section (e.g. `LAST MOW`). */
export default function Eyebrow({ children, style, testID }: Props) {
  return (
    <Text style={[styles.eyebrow, style]} testID={testID}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  eyebrow: {
    fontSize: typography.eyebrow,
    fontWeight: '400',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
});
