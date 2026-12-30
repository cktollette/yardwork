import { StatusBar } from 'expo-status-bar';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ErrorState from '../components/ErrorState';
import { formatMowDate } from '../mow/format';
import type { RootStackScreenProps } from '../mow/navigation';
import { colors, spacing, typography } from '../theme';
import { CloseButton } from './AlbumChrome';
import { jobTitle, type AlbumPhoto } from './albumPhotos';
import { useAlbum } from './useAlbum';

type Props = RootStackScreenProps<'LawnAlbumPhoto'>;

const OPEN_LABEL = {
  mow: 'Open mow',
  leaf_cleanup: 'Open leaf cleanup',
  pre_emergent: 'Open pre-emergent',
};

/** `After - Mow`, `Before - Leaf cleanup`. */
export const viewerSubtitle = (p: AlbumPhoto) =>
  `${p.slot === 'after' ? 'After' : 'Before'} - ${jobTitle(p.job)}`;

/**
 * The album's viewer (lawn-album.md section 4): a full-screen pager over the
 * album in the grid's order, opened at the tapped photo, each photo contained.
 * `Open mow` closes it and opens that session. A file that goes missing while
 * open is dropped and the next photo shows.
 */
export default function LawnAlbumPhotoScreen({ navigation, route }: Props) {
  const { status, data, reload } = useAlbum();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [current, setCurrent] = useState<string>(route.params.uri);
  const photos = useMemo(() => (data ?? []).filter((p) => !gone.has(p.uri)), [data, gone]);
  const index = Math.max(
    0,
    photos.findIndex((p) => p.uri === current),
  );
  const photo: AlbumPhoto | undefined = photos[index];
  // The index the pager opens at; fixed once the album has loaded.
  const [startIndex, setStartIndex] = useState<number | null>(null);
  if (startIndex === null && data !== null) {
    setStartIndex(Math.max(0, photos.findIndex((p) => p.uri === route.params.uri)));
  }

  const onScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const i = Math.round(e.nativeEvent.contentOffset.x / width);
      const p = photos[Math.min(Math.max(i, 0), photos.length - 1)];
      if (p) setCurrent(p.uri);
    },
    [photos, width],
  );

  const dropMissing = (uri: string) => {
    if (__DEV__) console.warn('[album] a photo failed to load in the viewer; left out');
    const next = photos[index + 1] ?? photos[index - 1];
    setGone((g) => new Set(g).add(uri));
    if (uri === current && next) setCurrent(next.uri);
  };

  const close = () => navigation.goBack();

  let body;
  if (status === 'error') {
    body = <ErrorState onRetry={reload} />;
  } else if (data === null || startIndex === null) {
    body = (
      <View style={styles.center}>
        <ActivityIndicator color={colors.textOnColor} />
      </View>
    );
  } else if (photo === undefined) {
    body = (
      <View style={styles.center}>
        <Text style={styles.missing}>No photos yet.</Text>
      </View>
    );
  } else {
    body = (
      <FlatList
        data={photos}
        keyExtractor={(p) => p.uri}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={Math.min(startIndex, photos.length - 1)}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={onScrollEnd}
        renderItem={({ item }) => (
          <View style={[styles.page, { width }]}>
            <Image
              source={{ uri: item.uri }}
              style={styles.image}
              resizeMode="contain"
              onError={() => dropMissing(item.uri)}
              accessibilityIgnoresInvertColors
            />
          </View>
        )}
        testID="album-viewer-pager"
      />
    );
  }

  return (
    <View style={styles.screen} testID="album-viewer">
      <StatusBar style="light" />
      {body}
      <View style={[styles.topBar, { top: insets.top + spacing.sm }]}>
        <CloseButton label="Close photo" onPress={close} testID="album-viewer-close" />
        {photo !== undefined && (
          <View style={styles.title} accessible accessibilityRole="header">
            <Text style={styles.date}>{formatMowDate(photo.takenAt)}</Text>
            <Text style={styles.sub}>{viewerSubtitle(photo)}</Text>
          </View>
        )}
        <View style={styles.balance} />
      </View>
      {photo !== undefined && (
        <View style={[styles.bottomBar, { bottom: insets.bottom + spacing.xl }]}>
          <Pressable
            onPress={() => {
              navigation.goBack();
              navigation.navigate('MowDetail', { mowId: photo.sessionId });
            }}
            accessibilityRole="button"
            hitSlop={8}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Text style={styles.open}>{OPEN_LABEL[photo.job]}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ink },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  missing: { fontSize: typography.bodySmall, color: colors.onPhotoSecondary },
  page: { flex: 1, justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  topBar: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: { flex: 1, alignItems: 'center' },
  balance: { width: 44 },
  date: { fontSize: typography.bodySmall, fontWeight: '600', color: colors.textOnColor },
  sub: { fontSize: typography.caption, color: colors.onPhotoSecondary },
  bottomBar: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  open: { fontSize: typography.bodySmall, fontWeight: '600', color: colors.textOnColor },
  pressed: { opacity: 0.7 },
});
