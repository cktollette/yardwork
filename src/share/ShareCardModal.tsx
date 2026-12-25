import { useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/Button';
import { analytics, cardSharedEvent } from '../analytics';
import { captureAndShare } from './captureAndShare';
import { readShareFormat, writeShareFormat, type ShareFormat } from './formatStore';
import MowShareCard, { SHARE_CARD_SIZE, STORY_HEIGHT } from './MowShareCard';
import type { ShareCardModel } from './shareCardModel';
import { colors, radii, spacing, typography } from '../theme';

const SHEET_RADIUS = 24;
const SHEET_PADDING = 24;
const PREVIEW_PANEL_PADDING = 16;
const MAX_PREVIEW = 360;
const PILL_HEIGHT = 36;
const STORY_PREVIEW_GROWTH = 1.25;
const STORY_PREVIEW_MAX_SHARE_OF_WINDOW = 0.45;
const DISABLED_OPACITY = 0.4;

const FORMATS: { format: ShareFormat; label: string }[] = [
  { format: 'square', label: 'Square' },
  { format: 'story', label: 'Story' },
];

/**
 * The preview box for a size: the square as before; a Story at the smaller of
 * 1.25 x the square and 45 percent of the window height, 9:16 (D-123), so the
 * sheet grows by a quarter at most and `Close` stays on an iPhone SE.
 */
export function previewBox(
  format: ShareFormat,
  previewSize: number,
  windowHeight: number,
): { width: number; height: number } {
  if (format === 'square') return { width: previewSize, height: previewSize };
  const height = Math.min(
    previewSize * STORY_PREVIEW_GROWTH,
    windowHeight * STORY_PREVIEW_MAX_SHARE_OF_WINDOW,
  );
  return { width: (height * SHARE_CARD_SIZE) / STORY_HEIGHT, height };
}

/**
 * The share sheet (docs/design/redesign.md, Share card, Share sheet): the shared
 * Sheet with a grabber, the title, the card scaled to fit inside a `background`
 * panel (so a white card reads against the white sheet without a border), then
 * `Share` and `Close`.
 *
 * `Square` / `Story` pills under the title pick the card size (D-123,
 * docs/design/share-stories.md); the choice is remembered on the device.
 *
 * The preview is a scaled copy; the capture target is a separate full-size
 * (1080 wide) copy of the chosen size rendered off-screen, so the PNG is
 * full-fidelity whatever the preview scale. A capture or share failure says so
 * in an Alert and leaves the sheet open; cancelling the iOS share sheet is not
 * a failure. A shown share sheet sends `card_shared`.
 */
export default function ShareCardModal({
  model,
  onClose,
}: {
  model: ShareCardModel;
  onClose: () => void;
}) {
  const cardRef = useRef<View>(null);
  const [sharing, setSharing] = useState(false);
  const [format, setFormat] = useState<ShareFormat>('square');
  // Set once the user picks, so a slow stored read never overrides their tap.
  const picked = useRef(false);
  const { width, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const previewSize = Math.min(
    width - SHEET_PADDING * 2 - PREVIEW_PANEL_PADDING * 2,
    MAX_PREVIEW,
  );
  const box = previewBox(format, previewSize, windowHeight);
  const scale = box.width / SHARE_CARD_SIZE;

  useEffect(() => {
    let live = true;
    void readShareFormat().then((stored) => {
      if (live && !picked.current) setFormat(stored);
    });
    return () => {
      live = false;
    };
  }, []);

  const choose = (next: ShareFormat) => {
    if (sharing) return;
    picked.current = true;
    setFormat(next);
    void writeShareFormat(next);
  };

  const onShare = async () => {
    if (sharing) return;
    // The size on screen is the size shared: a stored read landing now must
    // not resize the capture target under captureRef.
    picked.current = true;
    setSharing(true);
    const shownFormat = format;
    try {
      const height = shownFormat === 'story' ? STORY_HEIGHT : SHARE_CARD_SIZE;
      const shared = await captureAndShare(cardRef, height);
      if (shared) analytics.track(cardSharedEvent(shownFormat, model));
      else Alert.alert('Could not share', 'Please try again.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[styles.sheet, { paddingBottom: SHEET_PADDING + insets.bottom }]}
          testID="share-sheet"
        >
          <View style={styles.grabber} testID="sheet-grabber" />
          <Text style={styles.title}>{model.sheetTitle}</Text>

          <View
            style={[styles.pills, sharing && styles.pillsDisabled]}
            accessibilityRole="radiogroup"
            accessibilityLabel="Card size"
            testID="share-format-pills"
          >
            {FORMATS.map(({ format: f, label }) => {
              const chosen = f === format;
              return (
                <Pressable
                  key={f}
                  onPress={() => choose(f)}
                  disabled={sharing}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: chosen, checked: chosen, disabled: sharing }}
                  accessibilityLabel={label}
                  style={[styles.pill, chosen ? styles.pillChosen : styles.pillOutline]}
                  testID={`share-format-${f}`}
                >
                  <Text style={[styles.pillText, chosen && styles.pillTextChosen]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.previewPanel} testID="share-preview-panel">
            <View
              style={[styles.previewBox, { width: box.width, height: box.height }]}
              testID="share-preview-box"
            >
              <View style={[styles.previewInner, { transform: [{ scale }] }]}>
                <MowShareCard model={model} format={format} />
              </View>
            </View>
          </View>

          <View style={styles.actions}>
            <Button
              label={sharing ? 'Sharing...' : 'Share'}
              variant="primary"
              fullWidth
              disabled={sharing}
              onPress={onShare}
            />
            <Button label="Close" variant="text" fullWidth disabled={sharing} onPress={onClose} />
          </View>
        </View>
      </View>

      {/* Off-screen full-size capture target (true 1080 layout). */}
      <View style={styles.offscreen} pointerEvents="none">
        <View ref={cardRef} collapsable={false}>
          <MowShareCard model={model} format={format} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.scrim,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    paddingHorizontal: SHEET_PADDING,
    paddingTop: spacing.md,
    gap: spacing.lg,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.track,
  },
  title: {
    fontSize: typography.sheetTitle,
    fontWeight: '700',
    color: colors.ink,
  },
  previewPanel: {
    alignItems: 'center',
    padding: PREVIEW_PANEL_PADDING,
    borderRadius: radii.lg,
    backgroundColor: colors.background,
  },
  previewBox: { overflow: 'hidden' },
  previewInner: {
    position: 'absolute',
    top: 0,
    left: 0,
    transformOrigin: 'top left',
  },
  actions: { gap: spacing.xs },
  pills: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  pillsDisabled: { opacity: DISABLED_OPACITY },
  pill: {
    height: PILL_HEIGHT,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    justifyContent: 'center',
    borderWidth: 1,
  },
  pillChosen: { backgroundColor: colors.primary, borderColor: colors.primary },
  pillOutline: { backgroundColor: 'transparent', borderColor: colors.outline },
  pillText: { fontSize: typography.bodySmall, fontWeight: '600', color: colors.ink },
  pillTextChosen: { color: colors.textOnColor },
  offscreen: { position: 'absolute', left: -10000, top: 0 },
});
