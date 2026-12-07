import { useRef, useState } from 'react';
import { Alert, Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/Button';
import { captureAndShare } from './captureAndShare';
import MowShareCard, { SHARE_CARD_SIZE } from './MowShareCard';
import type { ShareCardModel } from './shareCardModel';
import { colors, radii, spacing, typography } from '../theme';

const SHEET_RADIUS = 24;
const SHEET_PADDING = 24;
const PREVIEW_PANEL_PADDING = 16;
const MAX_PREVIEW = 360;

/**
 * The share sheet (docs/design/redesign.md, Share card, Share sheet): the shared
 * Sheet with a grabber, the title, the card scaled to fit inside a `background`
 * panel (so a white card reads against the white sheet without a border), then
 * `Share` and `Close`.
 *
 * The preview is a scaled copy; the capture target is a separate full-size
 * (1080) copy rendered off-screen, so the PNG is full-fidelity whatever the
 * preview scale. A capture or share failure says so in an Alert and leaves the
 * sheet open; cancelling the iOS share sheet is not a failure.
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
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const previewSize = Math.min(
    width - SHEET_PADDING * 2 - PREVIEW_PANEL_PADDING * 2,
    MAX_PREVIEW,
  );
  const scale = previewSize / SHARE_CARD_SIZE;

  const onShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const shared = await captureAndShare(cardRef);
      if (!shared) Alert.alert('Could not share', 'Please try again.');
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

          <View style={styles.previewPanel} testID="share-preview-panel">
            <View style={[styles.previewBox, { width: previewSize, height: previewSize }]}>
              <View style={[styles.previewInner, { transform: [{ scale }] }]}>
                <MowShareCard model={model} />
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
          <MowShareCard model={model} />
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
  offscreen: { position: 'absolute', left: -10000, top: 0 },
});
