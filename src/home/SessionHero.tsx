import { Pressable, StyleSheet, Text, View } from 'react-native';
import Button from '../components/Button';
import DisplayText from '../components/DisplayText';
import type { LawnArtZone } from '../lawn/lawnArtGeometry';
import StreakRing from '../components/StreakRing';
import { colors, spacing, typography } from '../theme';
import HeroPicture, { type ScrimStop } from './HeroPicture';
import type { HeroStat } from './heroModel';

export const SESSION_PHOTO_HEIGHT = 452;
export const SESSION_PLAIN_HEIGHT = 200;
/** Scrim at the top only, for the wordmark. */
export const SESSION_SCRIM: readonly ScrimStop[] = [
  { at: 0, opacity: 0.62 },
  { at: 0.26, opacity: 0 },
];
const RING_SIZE = 82;
const RING_BAND = 8;

type Props = {
  photoUri: string | null;
  label: string;
  duration: string;
  streak: number;
  ringFull: boolean;
  status: string | null;
  stats: HeroStat[];
  /** The filled button in the block, or null (none while a mow runs). */
  action: { label: string; onPress: () => void } | null;
  onOpen: () => void;
  /** The zones the session covered, for the map when there is no photo. */
  mapZones?: LawnArtZone[];
  /** The picture's drawn height, for the status bar. */
  onPictureHeight?: (height: number) => void;
};

/**
 * The Session hero (bold-home.md): the session's After photo (else plain),
 * then on `surface` the label, the duration, the streak ring, the status line
 * when the week is not in the good state, up to three stats, and the filled
 * button. The picture and the block open Mow detail and read as one element;
 * the button is its own.
 */
export default function SessionHero({
  photoUri,
  label,
  duration,
  streak,
  ringFull,
  status,
  stats,
  action,
  onOpen,
  mapZones,
  onPictureHeight,
}: Props) {
  const statText = stats.map((s) => `${s.value} ${s.label}`).join(', ');
  const a11y = [label, duration, status, statText, `${streak} week streak`]
    .filter((x): x is string => x !== null && x !== '')
    .join('. ');
  return (
    <View testID="session-hero">
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        accessibilityHint="Opens mow detail"
        style={({ pressed }) => pressed && styles.pressed}
      >
        <HeroPicture
          photoUri={photoUri}
          photoHeight={SESSION_PHOTO_HEIGHT}
          plainHeight={SESSION_PLAIN_HEIGHT}
          scrim={SESSION_SCRIM}
          map={mapZones}
          onHeight={onPictureHeight}
          testID="session-hero-picture"
        />
        <View style={[styles.block, action === null && styles.blockEnd]}>
          <View style={styles.top}>
            <View style={styles.main}>
              <Text style={styles.label}>{label}</Text>
              <DisplayText size={typography.heroSession}>{duration}</DisplayText>
              {status !== null && <Text style={styles.status}>{status}</Text>}
            </View>
            <View style={styles.ring}>
              <StreakRing value={streak} size={RING_SIZE} band={RING_BAND} full={ringFull} />
              <Text style={styles.ringLabel}>week streak</Text>
            </View>
          </View>
          {stats.length > 0 && (
            <View style={styles.stats}>
              {stats.map((s, i) => (
                <View key={s.label} style={[styles.stat, i > 0 && styles.statRule]}>
                  <Text style={styles.statValue}>{s.value}</Text>
                  <Text style={styles.statLabel}>{s.label}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </Pressable>
      {action !== null && (
        <View style={styles.action}>
          <Button label={action.label} variant="primary" fullWidth onPress={action.onPress} />
        </View>
      )}
    </View>
  );
}

const PAD = 20;

const styles = StyleSheet.create({
  block: { backgroundColor: colors.surface, paddingHorizontal: PAD, paddingTop: PAD },
  blockEnd: { paddingBottom: PAD },
  top: { flexDirection: 'row', alignItems: 'center' },
  main: { flex: 1, marginRight: spacing.md },
  label: { fontSize: typography.homeLabel, fontWeight: '500', color: colors.textSecondary },
  status: { marginTop: spacing.xs, fontSize: typography.homeLabel, color: colors.textSecondary },
  ring: { alignItems: 'center' },
  ringLabel: { marginTop: spacing.xs, fontSize: typography.caption, color: colors.textSecondary },
  stats: { flexDirection: 'row', marginTop: spacing.lg },
  stat: { flex: 1 },
  statRule: { paddingLeft: spacing.md, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.outline },
  statValue: { fontSize: typography.body, fontWeight: '600', color: colors.ink },
  statLabel: { marginTop: 2, fontSize: typography.caption, color: colors.textSecondary },
  action: { backgroundColor: colors.surface, padding: PAD },
  pressed: { opacity: 0.85 },
});
