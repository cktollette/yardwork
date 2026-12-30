import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Card from '../components/Card';
import Eyebrow from '../components/Eyebrow';
import { colors, spacing, typography } from '../theme';
import type { AlbumPhoto } from './albumPhotos';

const TILES = 4;

type Props = {
  photos: AlbumPhoto[];
  onOpen: () => void;
};

const countLabel = (n: number) => `${n} ${n === 1 ? 'photo' : 'photos'}`;

/**
 * The Album card on the Lawn tab (lawn-album.md section 2): the newest
 * photos as a strip of square tiles, `+N` on the fourth when there are more.
 * With none, a line on how photos get here, not pressable.
 */
export default function LawnAlbumCard({ photos, onOpen }: Props) {
  if (photos.length === 0) {
    return (
      <View testID="lawn-album-card">
        <Card>
          <Eyebrow>LAWN ALBUM</Eyebrow>
          <Text style={styles.empty}>
            Photos from your mows collect here. Add a Before or After photo when you save a mow.
          </Text>
        </Card>
      </View>
    );
  }
  const more = photos.length > TILES ? photos.length - (TILES - 1) : 0;
  const shown = photos.slice(0, TILES);
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`Lawn Album, ${countLabel(photos.length)}`}
      style={({ pressed }) => pressed && styles.pressed}
      testID="lawn-album-card"
    >
      <Card>
        <View style={styles.top}>
          <Eyebrow>LAWN ALBUM</Eyebrow>
          <View style={styles.count}>
            <Text style={styles.countText}>{countLabel(photos.length)}</Text>
            <Chevron />
          </View>
        </View>
        <View style={styles.strip}>
          {Array.from({ length: TILES }, (_, i) => {
            const photo = shown[i];
            if (photo === undefined) return <View key={`empty-${i}`} style={styles.slot} />;
            const last = i === TILES - 1 && more > 0;
            return (
              <View key={`${photo.sessionId}-${photo.slot}`} style={[styles.slot, styles.tile]}>
                <Image source={{ uri: photo.uri }} style={styles.image} resizeMode="cover" />
                {last && (
                  <View style={styles.wash} testID="lawn-album-more">
                    <Text style={styles.moreText}>{`+${more}`}</Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </Card>
    </Pressable>
  );
}

function Chevron() {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" accessibilityElementsHidden>
      <Path
        d="M6 3l5 5-5 5"
        fill="none"
        stroke={colors.textSecondary}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  empty: { marginTop: spacing.sm, fontSize: typography.bodySmall, color: colors.textSecondary },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  countText: { fontSize: typography.bodySmall, color: colors.textSecondary },
  strip: { flexDirection: 'row', gap: 4, marginTop: spacing.md },
  slot: { flex: 1, aspectRatio: 1 },
  tile: { borderRadius: 8, overflow: 'hidden', backgroundColor: colors.background },
  image: { width: '100%', height: '100%' },
  wash: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.photoMoreWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: { fontSize: 17, fontWeight: '600', color: colors.textOnColor },
  pressed: { opacity: 0.7 },
});
