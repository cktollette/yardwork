import { Pressable, StyleSheet, Text, View } from 'react-native';
import DisplayText from '../components/DisplayText';
import type { LawnArtZone } from '../lawn/lawnArtGeometry';
import { colors, spacing, typography } from '../theme';
import HeroPicture, { type ScrimStop } from './HeroPicture';
import type { HeroStat } from './heroModel';

export const SEASON_HERO_HEIGHT = 560;
export const SEASON_SCRIM: readonly ScrimStop[] = [
  { at: 0, opacity: 0.42 },
  { at: 0.22, opacity: 0 },
  { at: 0.32, opacity: 0 },
  { at: 0.62, opacity: 0.8 },
  { at: 0.88, opacity: 0.9 },
];
/**
 * Where the top of the bottom block (`Your 2026 season`) sits, as a fraction
 * of the hero's height, with a margin. The scrim must give white text 4.5:1
 * there over a pure white photo (bold-home.md); the test checks it.
 */
export const SEASON_LABEL_AT = 0.55;
/** Text in the block is capped so it cannot grow up into the lawn art. */
const MAX_SCALE = 1.2;
/** Room under the lawn art for the bottom block (label, count, stats, button). */
const BOTTOM_BLOCK = 250;

type Props = {
  photoUri: string | null;
  /** The lawn: the map when there is no photo, `LawnArt` while it loads. */
  zones: LawnArtZone[];
  year: number;
  mows: number;
  stats: HeroStat[];
  onSeeSeason: () => void;
  onHeight?: (height: number) => void;
};

/**
 * The Season hero (bold-home.md): Dec 1 to the end of February, while a
 * Season Recap exists and the week has no session. The newest After photo of
 * the recap year (else the lawn on plain), `Your 2026 season`, the count, up to
 * three stats, and `See your season`, which opens the recap share sheet. Reads
 * as one element; the button is its own.
 */
export default function SeasonHero({
  photoUri,
  zones,
  year,
  mows,
  stats,
  onSeeSeason,
  onHeight,
}: Props) {
  const count = `${mows} ${mows === 1 ? 'mow' : 'mows'}`;
  const statText = stats.map((s) => `${s.value} ${s.label}`).join(', ');
  const a11y = [`Your ${year} season`, count, statText].filter((x) => x !== '').join('. ');
  return (
    <View testID="season-hero">
      <HeroPicture
        photoUri={photoUri}
        photoHeight={SEASON_HERO_HEIGHT}
        plainHeight={SEASON_HERO_HEIGHT}
        scrim={SEASON_SCRIM}
        lawn={zones}
        map={zones}
        artReserve={BOTTOM_BLOCK}
        onHeight={onHeight}
        testID="season-hero-picture"
      >
        <View style={styles.bottom}>
          <View accessible accessibilityLabel={a11y}>
            <Text style={styles.label} maxFontSizeMultiplier={MAX_SCALE}>{`Your ${year} season`}</Text>
            <DisplayText size={typography.heroSeason} color={colors.onPhoto}>
              {count}
            </DisplayText>
            {stats.length > 0 && (
              <View style={styles.stats}>
                {stats.map((s, i) => (
                  <View key={s.label} style={[styles.stat, i > 0 && styles.statRule]}>
                    <Text style={styles.statValue} maxFontSizeMultiplier={MAX_SCALE}>{s.value}</Text>
                    <Text style={styles.statLabel} maxFontSizeMultiplier={MAX_SCALE}>{s.label}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
          <Pressable
            onPress={onSeeSeason}
            accessibilityRole="button"
            accessibilityLabel="See your season"
            accessibilityHint="Opens your season recap to share"
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          >
            <Text style={styles.buttonText} maxFontSizeMultiplier={MAX_SCALE}>See your season</Text>
          </Pressable>
        </View>
      </HeroPicture>
    </View>
  );
}

const styles = StyleSheet.create({
  bottom: { position: 'absolute', left: 20, right: 20, bottom: 20 },
  label: { fontSize: 16, fontWeight: '600', color: colors.onPhoto },
  stats: { flexDirection: 'row', marginTop: spacing.sm },
  stat: { flex: 1 },
  statRule: {
    paddingLeft: spacing.md,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255, 255, 255, 0.35)',
  },
  statValue: { fontSize: 18, fontWeight: '600', color: colors.onPhoto },
  statLabel: { marginTop: 2, fontSize: typography.caption, color: colors.onPhotoSecondary },
  button: {
    marginTop: spacing.lg,
    height: 50,
    borderRadius: 10,
    backgroundColor: colors.onPhoto,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 16, fontWeight: '600', color: colors.ink },
  pressed: { opacity: 0.85 },
});
