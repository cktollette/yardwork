import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { comparePair, jobTitle, type AlbumPhoto } from './albumPhotos';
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

  const pagerRef = useRef<FlatList<AlbumPhoto>>(null);
  // Where the pager must sit after a drop: the photo on screen keeps its page.
  const [scrollTo, setScrollTo] = useState<number | null>(null);
  useEffect(() => {
    if (scrollTo === null) return;
    pagerRef.current?.scrollToIndex({ index: scrollTo, animated: false });
    setScrollTo(null);
  }, [scrollTo]);

  // A neighbour page can fail too (FlatList renders pages beside this one).
  const dropMissing = (uri: string) => {
    if (__DEV__) console.warn('[album] a photo failed to load in the viewer; left out');
    const dropped = photos.findIndex((p) => p.uri === uri);
    if (dropped < 0) return;
    setGone((g) => new Set(g).add(uri));
    if (uri === current) {
      // Show the next photo; the last one falls back to the one before it.
      const next = photos[dropped + 1] ?? photos[dropped - 1];
      if (next) setCurrent(next.uri);
      if (!photos[dropped + 1] && dropped > 0) setScrollTo(dropped - 1);
    } else if (dropped < index) {
      // Pages before this one shift left by one: follow the photo on screen.
      setScrollTo(index - 1);
    }
  };

  // Every photo gone while open: nothing to show, back to the album.
  const empty = data !== null && photos.length === 0;
  useEffect(() => {
    if (empty) navigation.goBack();
  }, [empty, navigation]);

  // The light ErrorState needs dark chrome to keep the close visible.
  const lightGround = status === 'error';

  const close = () => navigation.goBack();
  const [spinner, setSpinner] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSpinner(true), 300);
    return () => clearTimeout(t);
  }, []);

  let body;
  if (status === 'error') {
    body = <ErrorState onRetry={reload} />;
  } else if (data === null || startIndex === null || photo === undefined) {
    body = (
      <View style={styles.center}>
        {spinner && <ActivityIndicator color={colors.textOnColor} />}
      </View>
    );
  } else {
    body = (
      <FlatList
        ref={pagerRef}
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
      <StatusBar style={lightGround ? 'dark' : 'light'} />
      {body}
      <View style={[styles.topBar, { top: insets.top + spacing.sm }]} pointerEvents="box-none">
        <CloseButton
          label="Close photo"
          onPress={close}
          testID="album-viewer-close"
          color={lightGround ? colors.ink : colors.textOnColor}
        />
        {photo !== undefined && (
          <View style={styles.title} accessible accessibilityRole="header">
            <Text style={styles.date}>{formatMowDate(photo.takenAt)}</Text>
            <Text style={styles.sub}>{viewerSubtitle(photo)}</Text>
          </View>
        )}
        <View style={styles.balance} />
      </View>
      {photo !== undefined && (
        <View
          style={[styles.bottomBar, { bottom: insets.bottom + spacing.xl }]}
          pointerEvents="box-none"
        >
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
          {photos.length >= 2 && (
            <Pressable
              onPress={() => {
                const pair = comparePair(photos, index);
                if (pair === null) return;
                navigation.navigate('LawnAlbumCompare', {
                  olderUri: pair[0].uri,
                  newerUri: pair[1].uri,
                });
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.capsule, pressed && styles.pressed]}
              testID="album-viewer-compare"
            >
              <Text style={styles.capsuleText}>Compare</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ink },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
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
  capsule: {
    height: 40,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: colors.greenLight,
    justifyContent: 'center',
  },
  capsuleText: { fontSize: typography.bodySmall, fontWeight: '600', color: colors.ink },
  pressed: { opacity: 0.7 },
});
