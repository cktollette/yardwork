import { Pressable, StyleSheet, Text, View } from 'react-native';
import DisplayText from '../components/DisplayText';
import LawnArt from '../lawn/LawnArt';
import type { LawnArtZone } from '../lawn/lawnArtGeometry';
import { colors, spacing, typography } from '../theme';
import { HOME_CARD_PADDING, HOME_CARD_RADIUS } from './HomeCard';

export const LAST_SESSION_HEIGHT = 124;
const ART_WIDTH = 132;

type Props = {
  /** `Last mow`, `Last leaf cleanup` or `Last pre-emergent`. */
  label: string;
  duration: string;
  /** `Dec 6 - 2,503 sq ft`, or the date alone with no area. */
  meta: string;
  /** The zones the session covered; none drops the art. */
  zones: LawnArtZone[];
  onOpen: () => void;
};

/**
 * The Last session card (bold-home.md), under a Season hero only: the lawn
 * on `deepGreen` at the left, then the label, the duration and the date.
 * Opens Mow detail. One button that reads its content.
 */
export default function LastSessionCard({ label, duration, meta, zones, onOpen }: Props) {
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${duration}. ${meta}`}
      accessibilityHint="Opens mow detail"
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      testID="last-session-card"
    >
      {zones.length > 0 && (
        <View style={styles.art} testID="last-session-art">
          <LawnArt zones={zones} height={LAST_SESSION_HEIGHT - 24} />
        </View>
      )}
      <View style={styles.text}>
        <Text style={styles.label} maxFontSizeMultiplier={1.3}>{label}</Text>
        <DisplayText size={typography.cardWordSmall}>{duration}</DisplayText>
        <Text style={styles.meta} maxFontSizeMultiplier={1.3}>{meta}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    minHeight: LAST_SESSION_HEIGHT,
    borderRadius: HOME_CARD_RADIUS,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  art: {
    width: ART_WIDTH,
    backgroundColor: colors.deepGreen,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  text: { flex: 1, justifyContent: 'center', paddingHorizontal: HOME_CARD_PADDING },
  label: { fontSize: typography.homeLabel, fontWeight: '500', color: colors.textSecondary },
  meta: { fontSize: typography.caption, color: colors.textSecondary },
  pressed: { opacity: 0.7 },
});
