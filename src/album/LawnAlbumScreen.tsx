import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/Button';
import Card, { CARD_PADDING } from '../components/Card';
import ErrorState from '../components/ErrorState';
import Eyebrow from '../components/Eyebrow';
import { formatMonthHeading, formatMowDate } from '../mow/format';
import type { RootStackScreenProps } from '../mow/navigation';
import { colors, spacing, typography } from '../theme';
import {
  firstAndLatest,
  jobTag,
  monthSections,
  photoLabel,
  type AlbumPhoto,
} from './albumPhotos';
import { useAlbum } from './useAlbum';

type Props = RootStackScreenProps<'LawnAlbum'>;

const PAD = 16;
const GAP = 2;
const SPINNER_DELAY_MS = 300;

/**
 * The Lawn Album (lawn-album.md section 3): a contact sheet of every session
 * photo, a section per month, 3 square tiles to a row. A tile opens the
 * viewer. Reloads on focus, so a photo added in Mow edit shows on return.
 */
export default function LawnAlbumScreen({ navigation }: Props) {
  const { status, data, reload } = useAlbum();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const tile = Math.floor((width - PAD * 2 - GAP * 2) / 3);
  const [spinner, setSpinner] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSpinner(true), SPINNER_DELAY_MS);
    return () => clearTimeout(t);
  }, []);

  if (status === 'error') return <ErrorState onRetry={reload} />;
  if (data === null) {
    return (
      <View style={[styles.screen, styles.center]} testID="lawn-album-loading">
        {spinner && <ActivityIndicator color={colors.textSecondary} />}
      </View>
    );
  }
  if (data.length === 0) {
    return (
      <View style={[styles.screen, styles.center, styles.emptyPad]}>
        <Text style={styles.empty}>
          No photos yet. Add a Before or After photo when you save a mow.
        </Text>
      </View>
    );
  }

  const sections = monthSections(data);
  const pair = firstAndLatest(data);
  const compareTile = Math.floor((width - PAD * 2 - CARD_PADDING * 2 - spacing.sm) / 2);
  const open = (photo: AlbumPhoto) => navigation.navigate('LawnAlbumPhoto', { uri: photo.uri });

  return (
    <SectionList
      style={styles.screen}
      contentContainerStyle={{ padding: PAD, paddingBottom: insets.bottom + spacing.xl }}
      sections={sections}
      keyExtractor={(row) => row.key}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        pair === null ? null : (
          <View testID="lawn-album-compare-card">
            <Card style={styles.compareCard}>
              <Eyebrow>FIRST AND LATEST</Eyebrow>
              <View style={styles.compareRow}>
                {[pair.first, pair.latest].map((p) => (
                  <View key={p.uri} style={{ width: compareTile }}>
                    <Image
                      source={{ uri: p.uri }}
                      style={[
                        styles.compareImage,
                        { width: compareTile, height: (compareTile * 3) / 4 },
                      ]}
                      resizeMode="cover"
                      accessibilityIgnoresInvertColors
                    />
                    <Text style={styles.compareDate}>{formatMowDate(p.takenAt)}</Text>
                  </View>
                ))}
              </View>
              <Button
                label="Compare"
                variant="secondary"
                fullWidth
                onPress={() =>
                  navigation.navigate('LawnAlbumCompare', {
                    olderUri: pair.first.uri,
                    newerUri: pair.latest.uri,
                  })
                }
              />
            </Card>
          </View>
        )
      }
      renderSectionHeader={({ section }) => (
        <Eyebrow style={[styles.month, section.key === sections[0].key && styles.first]}>
          {formatMonthHeading(section.monthStart)}
        </Eyebrow>
      )}
      renderItem={({ item }) => (
        <View style={styles.row}>
          {item.photos.map((photo) => (
            <Tile
              key={`${photo.sessionId}-${photo.slot}`}
              photo={photo}
              size={tile}
              onPress={open}
            />
          ))}
        </View>
      )}
      testID="lawn-album-grid"
    />
  );
}

function Tile({
  photo,
  size,
  onPress,
}: {
  photo: AlbumPhoto;
  size: number;
  onPress: (p: AlbumPhoto) => void;
}) {
  const tag = jobTag(photo.job);
  return (
    <Pressable
      onPress={() => onPress(photo)}
      accessibilityRole="imagebutton"
      accessibilityLabel={photoLabel(photo, formatMowDate(photo.takenAt))}
      style={({ pressed }) => [{ width: size, height: size }, pressed && styles.pressed]}
      testID="lawn-album-tile"
    >
      <Image source={{ uri: photo.uri }} style={styles.image} resizeMode="cover" />
      {tag !== null && (
        <View style={styles.tag}>
          <Text style={styles.tagText}>{tag}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center' },
  emptyPad: { paddingHorizontal: spacing.xl },
  empty: { fontSize: typography.bodySmall, color: colors.textSecondary, textAlign: 'center' },
  month: { marginTop: spacing.lg, marginBottom: spacing.sm },
  first: { marginTop: 0 },
  row: { flexDirection: 'row', gap: GAP, marginBottom: GAP },
  image: { width: '100%', height: '100%' },
  tag: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  tagText: { fontSize: 11, fontWeight: '600', color: colors.ink },
  pressed: { opacity: 0.7 },
  compareCard: { marginBottom: spacing.xl },
  compareRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  compareImage: { borderRadius: 8 },
  compareDate: { marginTop: 6, fontSize: typography.caption, color: colors.textSecondary },
});
