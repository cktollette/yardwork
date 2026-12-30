import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { generateId } from '../mow/id';
import type { PhotoStore } from './PhotoStore';

/**
 * Local-filesystem PhotoStore: copies picked images into an app-owned directory,
 * downscaled and re-encoded as JPEG. Uses the expo-file-system `File` /
 * `Directory` / `Paths` API and the expo-image-manipulator context API
 * (`manipulate().resize().renderAsync()`), the replacements for the legacy
 * `expo-file-system/legacy` calls and `manipulateAsync` (chore #43).
 */

/** Longest-edge cap in px. Covers a full-screen detail view on a 3x device with
 *  headroom; these render as card thumbnails / detail, not print. */
const MAX_EDGE = 1600;
/** JPEG quality (0..1). 0.7 is a ~10x size cut with no visible thumbnail loss. */
const QUALITY = 0.7;
/** App-owned subdirectory under the document dir. */
const SUBDIR = 'mow-photos';

function storeDir(): Directory {
  return new Directory(Paths.document, SUBDIR);
}

export class FileSystemPhotoStore implements PhotoStore {
  isStored(uri: string): boolean {
    const dir = storeDir().uri;
    return uri.startsWith(dir) && uri.length > dir.length && !uri.includes('..');
  }

  exists(uri: string): boolean {
    if (!uri) return false;
    try {
      return new File(uri).exists;
    } catch {
      return false;
    }
  }

  async copyIntoStore(sourceUri: string): Promise<string> {
    // Re-encode: downscale + JPEG compress. The re-encode also STRIPS EXIF,
    // including the GPS tags a camera stamps on a home photo (D-057) - the
    // stored file carries no location metadata.
    const context = ImageManipulator.manipulate(sourceUri).resize({ width: MAX_EDGE });
    let saved: { uri: string };
    try {
      const image = await context.renderAsync();
      try {
        saved = await image.saveAsync({ compress: QUALITY, format: SaveFormat.JPEG });
      } finally {
        image.release();
      }
    } finally {
      context.release();
    }
    // mkdir -p semantics: no throw when the directory already exists.
    const dir = storeDir();
    dir.create({ intermediates: true, idempotent: true });
    const dest = new File(dir, `${generateId()}.jpg`);
    // `move` is async in this version (the folder and file calls above are
    // sync), so it is awaited and a failed move rejects the copy.
    // Move the manipulator's temp output into the app dir (it's already a fresh
    // re-encoded file, so a move - not copy - leaves nothing behind).
    await new File(saved.uri).move(dest);
    return dest.uri;
  }

  async deleteFile(uri: string | undefined): Promise<void> {
    if (!uri) return; // nothing to delete
    // Idempotent (D-027 rule): a missing file is a no-op, as the legacy
    // `deleteAsync({ idempotent: true })` was. `File.delete()` throws on a
    // missing file, so check first. Any other failure still rejects.
    const file = new File(uri);
    if (!file.exists) return;
    file.delete();
  }
}
