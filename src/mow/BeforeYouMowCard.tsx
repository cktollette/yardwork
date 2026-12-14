import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Card from '../components/Card';
import Eyebrow from '../components/Eyebrow';
import { colors, radii, spacing, typography } from '../theme';
import HocField from './HocField';

type Props = {
  /** The staged Before photo, or undefined while none is taken. */
  photoUri: string | undefined;
  /** The height of cut to show: set on the card, else the last mow's. */
  hocInches: number | undefined;
  /** Empty tile tapped: open the camera. */
  onTakePhoto: () => void;
  /** Filled tile tapped: offer Retake / Remove. */
  onPhotoOptions: () => void;
  onHocChange: (value: number | undefined) => void;
  onSkip: () => void;
  /** True while a photo is being staged: the tile does nothing. */
  busy?: boolean;
};

/** Tile size from the spec, smaller on a phone shorter than 700 pt. */
const TILE = 72;
const TILE_SMALL = 56;
const SMALL_PHONE_HEIGHT = 700;

/**
 * The Before you mow card (D-113, redesign spec, Mow (record)): shown under the
 * clock while a timed mow runs or is paused, so the Before photo and the height
 * of cut are asked for when the mower starts, not remembered at Save. The
 * `BEFORE YOU MOW` eyebrow and `Skip`, then a camera-only photo tile beside the
 * shared height of cut row. Presentation only: the screen stages the photo and
 * keeps the values in the timer state.
 */
export default function BeforeYouMowCard({
  photoUri,
  hocInches,
  onTakePhoto,
  onPhotoOptions,
  onHocChange,
  onSkip,
  busy = false,
}: Props) {
  const { height } = useWindowDimensions();
  const tile = height < SMALL_PHONE_HEIGHT ? TILE_SMALL : TILE;
  const tileSize = { width: tile, height: tile };

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Eyebrow>BEFORE YOU MOW</Eyebrow>
        <Pressable
          onPress={onSkip}
          accessibilityRole="button"
          accessibilityLabel="Skip"
          hitSlop={12}
          style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
        >
          <Text style={styles.skipLabel}>Skip</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        {photoUri ? (
          <Pressable
            onPress={onPhotoOptions}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Before photo"
            testID="before-tile-filled"
            style={({ pressed }) => [styles.tile, tileSize, pressed && styles.pressed]}
          >
            <Image source={{ uri: photoUri }} style={styles.photo} resizeMode="cover" />
            <View style={styles.tag}>
              <Text style={styles.tagLabel}>Before</Text>
            </View>
          </Pressable>
        ) : (
          <Pressable
            onPress={onTakePhoto}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Take a before photo"
            testID="before-tile-empty"
            style={({ pressed }) => [
              styles.tile,
              styles.empty,
              tileSize,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.plus}>+</Text>
            <Text style={styles.tileLabel}>Before</Text>
          </Pressable>
        )}
        <View style={styles.hoc}>
          <HocField value={hocInches} onChange={onHocChange} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', marginTop: spacing.xl, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  skip: { minHeight: 44, justifyContent: 'center' },
  skipLabel: { fontSize: typography.bodySmall, fontWeight: '500', color: colors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  tile: { borderRadius: radii.md, overflow: 'hidden', backgroundColor: colors.background },
  empty: { alignItems: 'center', justifyContent: 'center', gap: 2 },
  plus: {
    fontSize: typography.heading,
    lineHeight: typography.heading + 4,
    color: colors.textSecondary,
  },
  tileLabel: { fontSize: typography.beforeTileLabel, fontWeight: '500', color: colors.ink },
  photo: { width: '100%', height: '100%' },
  tag: {
    position: 'absolute',
    left: spacing.xs,
    bottom: spacing.xs,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 2,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
  },
  tagLabel: { fontSize: typography.footnote, fontWeight: '600', color: colors.ink },
  hoc: { flex: 1 },
  pressed: { opacity: 0.7 },
});
