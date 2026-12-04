import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, typography } from '../theme';

type Props = {
  title: string;
};

/**
 * Header/Large for a tab's root screen (Log, Lawn): a 30 bold title, left
 * aligned, sitting directly on the ground under the status bar. The tab hides
 * its navigator header and renders this at the top of its own content.
 */
export default function LargeHeader({ title }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + spacing.lg }]}>
      <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.background,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  title: {
    fontSize: typography.largeTitle,
    fontWeight: '700',
    color: colors.ink,
  },
});
