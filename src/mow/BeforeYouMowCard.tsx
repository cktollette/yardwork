import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Card from '../components/Card';
import Eyebrow from '../components/Eyebrow';
import { colors, radii, spacing, typography } from '../theme';
import HocField from './HocField';

/** One Smart checklists row as the card draws it (D-117). */
export type BeforeChecklistRow = {
  id: string;
  title: string;
  reason: string;
  checked: boolean;
};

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
  /** Smart checklists rows, already capped; none draws no rule and no section. */
  checklist?: readonly BeforeChecklistRow[];
  onToggleCheck?: (id: string) => void;
};

/** Tile size from the spec, smaller on a phone shorter than 700 pt. */
const TILE = 72;
const TILE_SMALL = 56;
export const SMALL_PHONE_HEIGHT = 700;
/** The round check, 22 pt (D-117). */
const CHECK_SIZE = 22;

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
  checklist = [],
  onToggleCheck,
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
      {checklist.length > 0 && (
        <View style={styles.checklist} testID="before-checklist">
          {checklist.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => onToggleCheck?.(item.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: item.checked }}
              accessibilityLabel={item.title}
              testID={`check-${item.id}`}
              style={({ pressed }) => [styles.checkRow, pressed && styles.pressed]}
            >
              <View style={[styles.checkCircle, item.checked && styles.checkCircleOn]}>
                {item.checked && (
                  <Svg width={12} height={12} viewBox="0 0 12 12" testID={`tick-${item.id}`}>
                    <Path
                      d="M2.5 6.2l2.3 2.3 4.7-5"
                      fill="none"
                      stroke={colors.textOnColor}
                      strokeWidth={1.8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                )}
              </View>
              <View style={styles.checkText}>
                <Text style={styles.checkTitle}>{item.title}</Text>
                <Text style={styles.checkReason} numberOfLines={2}>
                  {item.reason}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}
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
  checklist: {
    borderTopWidth: 1,
    borderTopColor: colors.hairlineOnSurface,
    paddingTop: spacing.xs,
    marginTop: spacing.xs,
  },
  checkRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  checkCircle: {
    width: CHECK_SIZE,
    height: CHECK_SIZE,
    borderRadius: CHECK_SIZE / 2,
    borderWidth: 1.5,
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkText: { flex: 1 },
  checkTitle: { fontSize: typography.bodySmall, fontWeight: '500', color: colors.ink },
  checkReason: { fontSize: typography.caption, color: colors.textSecondary },
  pressed: { opacity: 0.7 },
});
