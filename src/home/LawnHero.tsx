import { Pressable, StyleSheet, Text, View } from 'react-native';
import DisplayText from '../components/DisplayText';
import type { LawnArtZone } from '../lawn/lawnArtGeometry';
import { colors, spacing, typography } from '../theme';
import HeroPicture, { type ScrimStop } from './HeroPicture';

export const LAWN_HERO_HEIGHT = 560;
export const LAWN_HERO_PLAIN_HEIGHT = 380;
export const FIRST_MOW_LINE = 'Log your first mow to start your season.';

type Props = {
  /** The lawn's zones (drawn on the picture). */
  zones: LawnArtZone[];
  /** `6,200` when the lawn has a size; null gives the plain 380 version with `Draw your lawn`. */
  areaText: string | null;
  onDrawLawn: () => void;
  /** The whole dark band's height (picture and link row), for the status bar. */
  onHeight?: (height: number) => void;
};

/** Over the map only: the plain ground needs none. */
export const LAWN_SCRIM: readonly ScrimStop[] = [
  { at: 0, opacity: 0.6 },
  { at: 0.24, opacity: 0 },
  { at: 0.38, opacity: 0 },
  { at: 0.78, opacity: 0.92 },
];

/**
 * The Lawn hero (bold-home.md): Home before any session. With zones, the
 * lawn's picture (the map; while it loads or whenever it cannot,
 * `LawnArt` on `deepGreen`), `Your lawn` and its size. With none, plain:
 * `Your season`, `0 mows` and the link to draw the lawn. Reads as one
 * element; the link is its own.
 */
export default function LawnHero({ zones, areaText, onDrawLawn, onHeight }: Props) {
  const drawn = areaText !== null;
  const label = drawn ? 'Your lawn' : 'Your season';
  const value = drawn ? `${areaText} sq ft` : '0 mows';
  return (
    <View
      testID="lawn-hero"
      onLayout={onHeight ? (e) => onHeight(e.nativeEvent.layout.height) : undefined}
    >
      <View accessible accessibilityLabel={`${label}. ${value}. ${FIRST_MOW_LINE}`}>
        <HeroPicture
          photoUri={null}
          photoHeight={LAWN_HERO_HEIGHT}
          plainHeight={drawn ? LAWN_HERO_HEIGHT : LAWN_HERO_PLAIN_HEIGHT}
          scrim={[]}
          lawn={drawn ? zones : undefined}
          map={drawn ? zones : undefined}
          mapScrim={LAWN_SCRIM}
        >
          <View style={styles.bottom}>
            <Text style={styles.label}>{label}</Text>
            <DisplayText size={typography.heroLawn} color={colors.onPhoto}>
              {value}
            </DisplayText>
            <Text style={styles.line}>{FIRST_MOW_LINE}</Text>
          </View>
        </HeroPicture>
      </View>
      {!drawn && (
        <View style={styles.linkRow}>
          <Pressable
            onPress={onDrawLawn}
            accessibilityRole="link"
            hitSlop={8}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Text style={styles.link}>Draw your lawn</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bottom: { position: 'absolute', left: 20, right: 20, bottom: 24 },
  label: { fontSize: 16, fontWeight: '600', color: colors.onPhoto },
  line: { marginTop: spacing.xs, fontSize: typography.bodySmall, color: colors.onPhotoSecondary },
  linkRow: { backgroundColor: colors.deepGreen, paddingHorizontal: 20, paddingBottom: 24 },
  link: { fontSize: typography.body, fontWeight: '600', color: colors.greenLight },
  pressed: { opacity: 0.7 },
});
