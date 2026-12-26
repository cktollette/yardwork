/**
 * The reference photo ("the ghost") for Klippa's camera (D-124,
 * docs/design/camera-overlay.md section 2). Pure: picks from photos already
 * in the app's store; the caller says which files still exist.
 *
 * 1. After slot, and this mow already has a Before photo: that Before photo.
 * 2. Otherwise the newest stored photo on any earlier session, After before
 *    Before within one session. Every job counts: it is the same lawn.
 * 3. No stored photo anywhere: null.
 *
 * A URI whose file is missing is skipped and the next one is tried.
 */

export type CameraSlot = 'before' | 'after';

/** The fields read from a stored session. */
export interface ReferenceSession {
  id: string;
  startedAt: number;
  beforePhotoUri?: string | null;
  afterPhotoUri?: string | null;
}

/** The mow the photo is for. */
export interface ReferenceContext {
  /** This mow's Before photo, staged or picked, when it has one. */
  before?: string;
  /** The mow being edited, so it is not its own reference. Absent for a new mow. */
  sessionId?: string;
  /** When this mow started. Earlier sessions are those that started before it. Absent: now. */
  startedAt?: number;
}

export interface ReferencePhoto {
  uri: string;
  /** `before`: this mow's own Before (rule 1). `last`: an earlier session's photo (rule 2). */
  source: 'before' | 'last';
}

const isUri = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

export function chooseReferencePhoto(
  sessions: readonly ReferenceSession[],
  slot: CameraSlot,
  current: ReferenceContext,
  exists: (uri: string) => boolean,
  now: number = Date.now(),
): ReferencePhoto | null {
  if (slot === 'after' && isUri(current.before) && exists(current.before)) {
    return { uri: current.before, source: 'before' };
  }
  const before = current.startedAt ?? now;
  const earlier = sessions
    .filter(
      (s) =>
        s.id !== current.sessionId &&
        typeof s.startedAt === 'number' &&
        Number.isFinite(s.startedAt) &&
        s.startedAt < before,
    )
    .sort((a, b) => b.startedAt - a.startedAt);
  for (const s of earlier) {
    for (const uri of [s.afterPhotoUri, s.beforePhotoUri]) {
      if (isUri(uri) && exists(uri)) return { uri, source: 'last' };
    }
  }
  return null;
}
