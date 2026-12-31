import { sessionJob, type JobRecord, type SessionJob } from '../mow/job';

/**
 * The Lawn Album's photos (docs/design/lawn-album.md, D-135). Pure: the file
 * check comes in as an argument, so the list tests without a file system.
 */

export type AlbumSlot = 'before' | 'after';

export interface AlbumPhoto {
  uri: string;
  sessionId: string;
  slot: AlbumSlot;
  job: SessionJob;
  /** The session's start. EXIF is stripped (D-057), so the session date is the photo date. */
  takenAt: number;
}

type Session = JobRecord & {
  id: string;
  startedAt: number;
  beforePhotoUri?: string;
  afterPhotoUri?: string;
};

const usable = (uri: unknown): uri is string => typeof uri === 'string' && uri.length > 0;

/**
 * Every Before and After photo on any session (mow, leaf cleanup,
 * pre-emergent), newest first; within one session After comes before Before.
 * A photo whose file is gone is dropped and dev-logged, never a broken tile.
 */
export function albumPhotos(
  sessions: readonly Session[],
  exists: (uri: string) => boolean,
): AlbumPhoto[] {
  const out: AlbumPhoto[] = [];
  const sorted = sessions
    .filter((s) => Number.isFinite(s.startedAt))
    .slice()
    .sort((a, b) => b.startedAt - a.startedAt);
  for (const s of sorted) {
    const job = sessionJob(s);
    for (const [slot, uri] of [
      ['after', s.afterPhotoUri],
      ['before', s.beforePhotoUri],
    ] as const) {
      if (!usable(uri)) continue;
      if (!exists(uri)) {
        if (__DEV__) console.warn(`[album] ${slot} photo of ${s.id} is missing; left out`);
        continue;
      }
      out.push({ uri, sessionId: s.id, slot, job, takenAt: s.startedAt });
    }
  }
  return out;
}

/** The oldest and the newest photo, for the Compare card; null under 2 photos. */
export function firstAndLatest(
  photos: readonly AlbumPhoto[],
): { first: AlbumPhoto; latest: AlbumPhoto } | null {
  if (photos.length < 2) return null;
  return { first: photos[photos.length - 1], latest: photos[0] };
}

/**
 * The pair the viewer's Compare opens with: this photo and the oldest, or the
 * newest when this one is the oldest. Null with one photo.
 */
export function comparePair(
  photos: readonly AlbumPhoto[],
  index: number,
): [AlbumPhoto, AlbumPhoto] | null {
  if (photos.length < 2 || index < 0 || index >= photos.length) return null;
  const oldest = photos.length - 1;
  return compareOrder(photos[index], photos[index === oldest ? 0 : oldest]);
}

/** Older first (the base), newer second. Ties keep the album order: Before under After. */
export function compareOrder(a: AlbumPhoto, b: AlbumPhoto): [AlbumPhoto, AlbumPhoto] {
  if (a.takenAt !== b.takenAt) return a.takenAt < b.takenAt ? [a, b] : [b, a];
  return a.slot === 'before' ? [a, b] : [b, a];
}

const dayNumber = (ms: number) => {
  const d = new Date(ms);
  // Calendar days in local time, safe across a DST change.
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
};

/** `Same day`, `1 day apart`, `86 days apart`: calendar days, local time. */
export function daysApart(a: number, b: number): string {
  const n = Math.abs(dayNumber(a) - dayNumber(b));
  if (n === 0) return 'Same day';
  return `${n} ${n === 1 ? 'day' : 'days'} apart`;
}

const JOB_NOUN: Record<SessionJob, string> = {
  mow: 'mow',
  leaf_cleanup: 'leaf cleanup',
  pre_emergent: 'pre-emergent',
};

/** `Mow`, `Leaf cleanup`, `Pre-emergent`. */
export const jobTitle = (job: SessionJob) =>
  JOB_NOUN[job].charAt(0).toUpperCase() + JOB_NOUN[job].slice(1);

/** `After photo, mow, Jun 14, 2026`, for a grid tile's label. */
export function photoLabel(photo: AlbumPhoto, date: string): string {
  return `${photo.slot === 'after' ? 'After' : 'Before'} photo, ${JOB_NOUN[photo.job]}, ${date}`;
}

/** The grid tile's corner tag: none for a mow (the default). */
export function jobTag(job: SessionJob): string | null {
  return job === 'leaf_cleanup' ? 'Leaves' : job === 'pre_emergent' ? 'Pre-emergent' : null;
}

/** Rows of 3 per month, for the album's SectionList. */
export type AlbumRow = { key: string; photos: AlbumPhoto[]; start: number };

export function monthSections(
  photos: readonly AlbumPhoto[],
): { key: string; monthStart: number; data: AlbumRow[] }[] {
  const sections: { key: string; monthStart: number; items: AlbumPhoto[]; first: number }[] = [];
  photos.forEach((p, i) => {
    const d = new Date(p.takenAt);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const last = sections[sections.length - 1];
    if (last && last.key === key) last.items.push(p);
    else
      sections.push({
        key,
        monthStart: new Date(d.getFullYear(), d.getMonth(), 1).getTime(),
        items: [p],
        first: i,
      });
  });
  return sections.map((s) => {
    const data: AlbumRow[] = [];
    for (let i = 0; i < s.items.length; i += 3) {
      data.push({ key: `${s.key}-${i}`, photos: s.items.slice(i, i + 3), start: s.first + i });
    }
    return { key: s.key, monthStart: s.monthStart, data };
  });
}

/** The divider's share of the box, clamped to 0..1. */
export const clampDivider = (x: number) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0.5);

/** Accessibility increment and decrement move the divider 10 percent. */
export const stepDivider = (x: number, dir: 1 | -1) =>
  clampDivider(Math.round((x + dir * 0.1) * 10) / 10);

/** `Newer photo shows 50 percent`. */
export const dividerValue = (x: number) => `Newer photo shows ${Math.round(x * 100)} percent`;

/**
 * The corner tags: `Jul 19` each, or `Jul 19, 2026` on both when the two
 * photos fall in different years.
 */
export function compareTags(
  older: AlbumPhoto,
  newer: AlbumPhoto,
  day: (ms: number) => string,
  date: (ms: number) => string,
): { older: string; newer: string } {
  const sameYear =
    new Date(older.takenAt).getFullYear() === new Date(newer.takenAt).getFullYear();
  const f = sameYear ? day : date;
  return { older: f(older.takenAt), newer: f(newer.takenAt) };
}

/**
 * Set one side of a comparison to `pick` and re-sort so the older photo is
 * always the base. Null when `pick` is the other side's photo (not allowed).
 */
export function pickSide(
  pair: [AlbumPhoto, AlbumPhoto],
  side: 0 | 1,
  pick: AlbumPhoto,
): [AlbumPhoto, AlbumPhoto] | null {
  const other = pair[side === 0 ? 1 : 0];
  if (other.uri === pick.uri) return null;
  return compareOrder(pick, other);
}
