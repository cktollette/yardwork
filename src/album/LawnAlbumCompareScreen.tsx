import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type AccessibilityActionEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import ErrorState from '../components/ErrorState';
import { formatMowDate, formatMowDay } from '../mow/format';
import type { RootStackScreenProps } from '../mow/navigation';
import { colors, spacing, typography } from '../theme';
import { CloseButton } from './AlbumChrome';
import {
  clampDivider,
  compareOrder,
  compareTags,
  daysApart,
  dividerValue,
  photoLabel,
  pickSide,
  stepDivider,
  type AlbumPhoto,
} from './albumPhotos';
import { useAlbum } from './useAlbum';
import { photoStore } from '../photos';

type Props = RootStackScreenProps<'LawnAlbumCompare'>;

const HANDLE = 44;
const THUMB = 56;

/**
 * Compare (lawn-album.md section 5): the older photo fills a 4:3 box and the
 * newer one is laid over it from the left edge to a divider you drag. Either
 * photo can be swapped from a strip of the whole album. Nothing is shared or
 * saved. A file gone while open closes Compare; a photo that fails to decode
 * shows a line in the box and the picker stays usable.
 */
export default function LawnAlbumCompareScreen({ navigation, route }: Props) {
  const { status, data, reload } = useAlbum();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const boxHeight = Math.round((width * 3) / 4);
  const [pair, setPair] = useState<[AlbumPhoto, AlbumPhoto] | null>(null);
  const [divider, setDivider] = useState(0.5);
  const [picking, setPicking] = useState<0 | 1 | null>(null);
  const [broken, setBroken] = useState<string | null>(null);

  // The pair from the route, once the album has loaded; a file gone closes Compare.
  const missing = useMemo(() => {
    if (data === null) return false;
    const has = (uri: string) => data.some((p) => p.uri === uri);
    return pair === null
      ? !has(route.params.olderUri) || !has(route.params.newerUri)
      : !has(pair[0].uri) || !has(pair[1].uri);
  }, [data, pair, route.params]);
  useEffect(() => {
    if (missing) navigation.goBack();
  }, [missing, navigation]);
  if (pair === null && data !== null && !missing) {
    const older = data.find((p) => p.uri === route.params.olderUri)!;
    const newer = data.find((p) => p.uri === route.params.newerUri)!;
    setPair(compareOrder(older, newer));
  }

  // Live width for the once-created responder.
  const widthRef = useRef(width);
  widthRef.current = width;
  // The box is full width, so the finger's pageX over the width is the share.
  const moveTo = (pageX: number) => setDivider(clampDivider(pageX / widthRef.current));
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        // Keep the drag: the modal must not take it over.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => moveTo(e.nativeEvent.pageX),
        onPanResponderMove: (e) => moveTo(e.nativeEvent.pageX),
      }),
    [],
  );

  const onA11yAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'increment') setDivider((d) => stepDivider(d, 1));
    if (e.nativeEvent.actionName === 'decrement') setDivider((d) => stepDivider(d, -1));
  };

  const close = () => navigation.goBack();
  // A file deleted while open closes Compare; a file that is there but will
  // not decode shows a line in the box.
  const onImageError = (uri: string) => {
    if (__DEV__) console.warn('[album] a compare photo failed to load');
    if (!photoStore.exists(uri)) {
      navigation.goBack();
      return;
    }
    setBroken(uri);
  };

  if (status === 'error') {
    return (
      <View style={styles.light}>
        <StatusBar style="dark" />
        <ErrorState onRetry={reload} />
        <View style={[styles.topBar, { top: insets.top + spacing.sm }]} pointerEvents="box-none">
          <CloseButton label="Close compare" onPress={close} color={colors.ink} />
        </View>
      </View>
    );
  }
  if (pair === null || data === null) {
    return (
      <View style={[styles.screen, styles.center]}>
        <StatusBar style="light" />
        <ActivityIndicator color={colors.textOnColor} />
      </View>
    );
  }

  const [older, newer] = pair;
  const tags = compareTags(older, newer, formatMowDay, formatMowDate);
  const x = divider * width;
  const failed = broken === older.uri || broken === newer.uri;
  const oldestFirst = data.slice().reverse();

  return (
    <View style={styles.screen} testID="album-compare">
      <StatusBar style="light" />
      <View style={[styles.topBar, { top: insets.top + spacing.sm }]} pointerEvents="box-none">
        <CloseButton label="Close compare" onPress={close} testID="album-compare-close" />
        <Text style={styles.gap} accessibilityRole="header">
          {daysApart(older.takenAt, newer.takenAt)}
        </Text>
        <View style={styles.balance} />
      </View>

      <View style={styles.middle}>
        <View
          style={[styles.box, { width, height: boxHeight }]}
          accessible
          testID="album-compare-box"
          {...(failed
            ? { accessibilityLabel: 'Could not load this photo.' }
            : {
                accessibilityRole: 'adjustable' as const,
                accessibilityLabel: 'Compare photos',
                accessibilityValue: { text: dividerValue(divider) },
                accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
                onAccessibilityAction: onA11yAction,
                ...pan.panHandlers,
              })}
        >
          {failed ? (
            <View style={[styles.center, styles.fill]}>
              <Text style={styles.failed}>Could not load this photo.</Text>
            </View>
          ) : (
            <>
              <Image
                source={{ uri: older.uri }}
                style={styles.fill}
                resizeMode="cover"
                onError={() => onImageError(older.uri)}
                accessibilityIgnoresInvertColors
                testID="album-compare-older"
              />
              <View style={[styles.clip, { width: x }]} testID="album-compare-newer-clip">
                <Image
                  source={{ uri: newer.uri }}
                  style={{ width, height: boxHeight }}
                  resizeMode="cover"
                  onError={() => onImageError(newer.uri)}
                  accessibilityIgnoresInvertColors
                />
              </View>
              <View style={[styles.line, { left: x - 1 }]} pointerEvents="none" />
              <View
                style={[styles.handle, { left: x - HANDLE / 2, top: boxHeight / 2 - HANDLE / 2 }]}
                pointerEvents="none"
              >
                <Chevrons />
              </View>
              <View style={[styles.tag, styles.tagLeft]} pointerEvents="none">
                <Text style={styles.tagText}>{tags.newer}</Text>
              </View>
              <View style={[styles.tag, styles.tagRight]} pointerEvents="none">
                <Text style={styles.tagText}>{tags.older}</Text>
              </View>
            </>
          )}
        </View>

        <View style={styles.pills}>
          {([1, 0] as const).map((side) => {
            const chosen = picking === side;
            return (
              <Pressable
                key={side}
                onPress={() => setPicking(chosen ? null : side)}
                accessibilityRole="button"
                accessibilityState={{ expanded: chosen }}
                accessibilityLabel={`${side === 1 ? 'Newer' : 'Older'} photo, ${formatMowDate(
                  pair[side].takenAt,
                )}`}
                style={[styles.pill, chosen ? styles.pillOn : styles.pillOff]}
                testID={`album-compare-pill-${side === 1 ? 'newer' : 'older'}`}
              >
                <Text style={[styles.pillText, chosen && styles.pillTextOn]}>
                  {formatMowDate(pair[side].takenAt)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {picking !== null && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.strip}
            testID="album-compare-strip"
          >
            {oldestFirst.map((p) => {
              const current = p.uri === pair[picking].uri;
              const other = p.uri === pair[picking === 0 ? 1 : 0].uri;
              return (
                <Pressable
                  key={p.uri}
                  disabled={other}
                  onPress={() => {
                    const next = pickSide(pair, picking, p);
                    if (next === null) return;
                    setPair(next);
                    setBroken(null);
                    setPicking(null);
                  }}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={photoLabel(p, formatMowDate(p.takenAt))}
                  accessibilityState={{ disabled: other, selected: current }}
                  style={[styles.thumb, current && styles.thumbOn, other && styles.thumbOff]}
                  testID="album-compare-thumb"
                >
                  <Image
                    source={{ uri: p.uri }}
                    style={styles.fill}
                    resizeMode="cover"
                    accessibilityIgnoresInvertColors
                  />
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

function Chevrons() {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Path
        d="M9 7l-5 5 5 5M15 7l5 5-5 5"
        fill="none"
        stroke={colors.ink}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ink },
  light: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center' },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  middle: { flex: 1, justifyContent: 'center' },
  topBar: {
    position: 'absolute',
    zIndex: 1,
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
  },
  gap: {
    flex: 1,
    textAlign: 'center',
    fontSize: typography.bodySmall,
    fontWeight: '600',
    color: colors.textOnColor,
  },
  balance: { width: 44 },
  box: { overflow: 'hidden', backgroundColor: colors.ink },
  clip: { position: 'absolute', top: 0, bottom: 0, left: 0, overflow: 'hidden' },
  line: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: colors.textOnColor },
  handle: {
    position: 'absolute',
    width: HANDLE,
    height: HANDLE,
    borderRadius: HANDLE / 2,
    backgroundColor: colors.textOnColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tag: {
    position: 'absolute',
    top: 8,
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  tagLeft: { left: 8 },
  tagRight: { right: 8 },
  tagText: { fontSize: 11, fontWeight: '600', color: colors.ink },
  failed: { fontSize: typography.bodySmall, color: colors.onPhotoSecondary },
  pills: { flexDirection: 'row', justifyContent: 'center', gap: spacing.md, marginTop: spacing.xl },
  pill: {
    height: 36,
    paddingHorizontal: spacing.lg,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
  },
  pillOff: { borderColor: colors.cameraControlEdge, backgroundColor: 'transparent' },
  pillOn: { borderColor: colors.greenLight, backgroundColor: colors.greenLight },
  pillText: { fontSize: typography.bodySmall, fontWeight: '600', color: colors.textOnColor },
  pillTextOn: { color: colors.ink },
  strip: { gap: 4, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  thumb: { width: THUMB, height: THUMB, overflow: 'hidden', borderRadius: 4 },
  thumbOn: { borderWidth: 2, borderColor: colors.greenLight },
  thumbOff: { opacity: 0.4 },
});
