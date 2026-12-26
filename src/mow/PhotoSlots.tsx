import { useCallback } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { takeLawnPhoto } from '../camera/lawnCamera';
import Eyebrow from '../components/Eyebrow';
import { colors, radii, spacing, typography } from '../theme';

/** The two fixed slots (D-057), not a list. */
export type PhotoSlot = 'before' | 'after';

type Props = {
  before: string | undefined;
  after: string | undefined;
  /** Set a slot to a freshly-picked source URI, or clear it with `undefined`. */
  onChange: (slot: PhotoSlot, uri: string | undefined) => void;
  disabled?: boolean;
  /**
   * The session the photos are for, so Klippa's camera can pick its reference
   * photo (D-124): the mow being edited (never its own reference) and when it
   * started. Absent for a new timed mow.
   */
  referenceContext?: { sessionId?: string; startedAt?: number };
};

const LABELS: Record<PhotoSlot, string> = { before: 'Before', after: 'After' };

/**
 * Launch the library for one slot (`Take photo` opens Klippa's own camera,
 * `takeLawnPhoto`, D-124). Returns the picked SOURCE (temp)
 * URI, or undefined when the user cancels or denies permission. The temp URI is
 * copied into app-owned storage by the repository at save time: this component
 * never touches the file store.
 */
export async function pickImage(source: 'library'): Promise<string | undefined> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    Alert.alert('Photo access needed', 'Enable access in Settings to add a photo.');
    return undefined;
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
  });
  if (result.canceled || !result.assets?.[0]) return undefined;
  return result.assets[0].uri;
}

/** Tile height from the redesign spec (Save mow, Photos card). */
const TILE_HEIGHT = 132;

export const PHOTO_CAPTION = 'Your After photo becomes the background of your share card.';

/**
 * Two optional before/after photo tiles for a mow, side by side under a
 * `PHOTOS` eyebrow. An empty tile is an Add affordance (camera or library); a
 * filled tile shows the photo under a white tag, replaces on tap, and has a
 * `Remove` action beneath it. Value/persistence live in the repository + the
 * PhotoStore; this is presentation + picker orchestration only.
 */
export default function PhotoSlots({
  before,
  after,
  onChange,
  disabled = false,
  referenceContext,
}: Props) {
  const pickInto = useCallback(
    (slot: PhotoSlot) => {
      Alert.alert(`${LABELS[slot]} photo`, undefined, [
        {
          text: 'Take photo',
          onPress: async () => {
            const uri = await takeLawnPhoto(slot, { ...referenceContext, before });
            if (uri) onChange(slot, uri);
          },
        },
        {
          text: 'Choose from library',
          onPress: async () => {
            const uri = await pickImage('library');
            if (uri) onChange(slot, uri);
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]);
    },
    [onChange, before, referenceContext],
  );

  return (
    <View style={styles.field}>
      <Eyebrow>PHOTOS</Eyebrow>
      <View style={styles.row}>
        {(['before', 'after'] as PhotoSlot[]).map((slot) => {
          const uri = slot === 'before' ? before : after;
          return (
            <View key={slot} style={styles.slot}>
              {uri ? (
                <>
                  <Pressable
                    onPress={() => pickInto(slot)}
                    disabled={disabled}
                    accessibilityRole="button"
                    accessibilityLabel={`Replace ${slot} photo`}
                    style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
                  >
                    <Image
                      source={{ uri }}
                      style={styles.photo}
                      accessibilityLabel={`${slot} photo`}
                      testID={`photo-${slot}`}
                    />
                    <View style={styles.tag}>
                      <Text style={styles.tagLabel}>{LABELS[slot]}</Text>
                    </View>
                  </Pressable>
                  <Pressable
                    onPress={() => onChange(slot, undefined)}
                    disabled={disabled}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${slot} photo`}
                    hitSlop={8}
                    style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
                  >
                    <Text style={styles.removeLabel}>Remove</Text>
                  </Pressable>
                </>
              ) : (
                <Pressable
                  onPress={() => pickInto(slot)}
                  disabled={disabled}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${slot} photo`}
                  style={({ pressed }) => [styles.tile, styles.empty, pressed && styles.pressed]}
                >
                  <Text style={styles.plus}>+</Text>
                  <Text style={styles.addLabel}>{`Add ${slot}`}</Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>
      <Text style={styles.caption}>{PHOTO_CAPTION}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  slot: { flex: 1, gap: spacing.xs },
  tile: {
    height: TILE_HEIGHT,
    borderRadius: radii.md,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  empty: { alignItems: 'center', justifyContent: 'center', gap: 2 },
  plus: {
    fontSize: typography.heading,
    lineHeight: typography.heading + 4,
    color: colors.textSecondary,
  },
  addLabel: { fontSize: typography.caption, fontWeight: '500', color: colors.ink },
  photo: { width: '100%', height: '100%' },
  tag: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
  },
  tagLabel: { fontSize: typography.footnote, fontWeight: '600', color: colors.ink },
  remove: { paddingVertical: spacing.xs, alignItems: 'center' },
  removeLabel: { fontSize: typography.caption, color: colors.textSecondary, fontWeight: '500' },
  caption: { fontSize: typography.caption, lineHeight: 18, color: colors.textSecondary },
  pressed: { opacity: 0.7 },
});
