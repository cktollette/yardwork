import type { RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { File } from 'expo-file-system';
import { SHARE_CARD_SIZE } from './MowShareCard';

/**
 * Capture the referenced card view to a PNG and hand it to the native iOS share
 * sheet, then delete the temp file. Cleanup runs on success, cancel, AND error
 * alike, so no temp file is ever orphaned, and nothing throws back into the UI.
 *
 * Resolves `true` when the share sheet was shown (shareAsync resolves on both
 * share and cancel, and a cancel is not a failure) and `false` when the capture
 * failed, sharing is unavailable, or the share sheet rejected. The caller tells
 * the user on `false`: a failure is never silent.
 *
 * Uses the modern expo-file-system File API (not /legacy) for the delete, in
 * line with the direction of chore #43.
 */
export async function captureAndShare(
  cardRef: RefObject<View | null>,
  height: number = SHARE_CARD_SIZE,
): Promise<boolean> {
  let uri: string | null = null;
  try {
    // Force an exact 1080 wide PNG (1080 square, or 1920 tall for a Story,
    // D-123) regardless of the on-screen preview scale.
    uri = await captureRef(cardRef, {
      format: 'png',
      width: SHARE_CARD_SIZE,
      height,
    });
    if (!(await Sharing.isAvailableAsync())) {
      if (__DEV__) console.warn('[share] sharing is not available on this device');
      return false;
    }
    await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
    return true;
  } catch (e) {
    // Capture or share failed. The finally block cleans up; the caller alerts.
    if (__DEV__) console.warn(`[share] capture or share failed: ${String(e)}`);
    return false;
  } finally {
    if (uri) {
      try {
        new File(uri).delete();
      } catch {
        // Already gone / not deletable: nothing to clean up.
      }
    }
  }
}
