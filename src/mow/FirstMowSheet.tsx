import { Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/Button';
import { colors, spacing, typography } from '../theme';

/**
 * One-time coaching shown the first time a mow is started. Copy is ASCII only,
 * no em dashes, and pinned by test: three steps and a single dismiss.
 */
export const FIRST_MOW_SHEET_TITLE = 'Your first mow';
export const FIRST_MOW_SHEET_SUB = 'Three steps. We keep the time.';
export const FIRST_MOW_SHEET_LINES = [
  'Start the timer.',
  'Mow. Keep your phone or watch on you so Apple Health can count your steps.',
  'Tap Finish, then Save.',
];
export const FIRST_MOW_SHEET_CONFIRM = 'Got it';

/** Sheet geometry from the redesign spec (Shared components, Sheet). */
const SHEET_RADIUS = 24;
const SHEET_PADDING = 24;
const BADGE_SIZE = 30;

export default function FirstMowSheet({
  visible,
  onDismiss,
}: {
  visible: boolean;
  onDismiss: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}
    >
      <View style={styles.backdrop}>
        <View
          style={[styles.sheet, { paddingBottom: SHEET_PADDING + insets.bottom }]}
          accessibilityViewIsModal
        >
          <View style={styles.grabber} testID="sheet-grabber" />
          <View style={styles.heading}>
            <Text style={styles.title}>{FIRST_MOW_SHEET_TITLE}</Text>
            <Text style={styles.sub}>{FIRST_MOW_SHEET_SUB}</Text>
          </View>
          <View style={styles.steps}>
            {FIRST_MOW_SHEET_LINES.map((line, i) => (
              <View key={line} style={styles.step}>
                <View style={styles.badge}>
                  <Text style={styles.badgeNumber}>{i + 1}</Text>
                </View>
                <Text style={styles.stepText}>{line}</Text>
              </View>
            ))}
          </View>
          <Button
            label={FIRST_MOW_SHEET_CONFIRM}
            variant="primary"
            fullWidth
            onPress={onDismiss}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.scrim,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    paddingHorizontal: SHEET_PADDING,
    paddingTop: spacing.md,
    gap: spacing.xl,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.track,
  },
  heading: { gap: spacing.xs },
  title: {
    fontSize: typography.sheetTitle,
    fontWeight: '700',
    color: colors.ink,
  },
  sub: {
    fontSize: typography.bodySmall,
    color: colors.textSecondary,
  },
  steps: { gap: spacing.lg },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  badge: {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: BADGE_SIZE / 2,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeNumber: {
    fontSize: typography.bodySmall,
    fontWeight: '700',
    color: colors.primary,
  },
  stepText: {
    flex: 1,
    fontSize: typography.body,
    lineHeight: 22,
    color: colors.ink,
  },
});
