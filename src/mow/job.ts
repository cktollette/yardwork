/**
 * Pure logic for a session's JOB: what the logged session was. Every record in
 * the log is a Mow record (the primary object); the job says whether it was a
 * mow (the default), a leaf cleanup, or a pre-emergent application. No UI, no
 * persistence.
 *
 * Not to be confused with `toolTypes` (the tools used on a mow: mow / trim /
 * edge / blow). A leaf cleanup records its METHODS instead.
 *
 * What a leaf cleanup counts toward (D-096): the week streak, hours, and
 * distance, like any session. It is not a mow, so it stays out of the mow
 * count, mowing cadence, area mowed, pace, and average height of cut. A
 * pre-emergent follows the same rule (docs/design/pre-emergent.md). Ask
 * `isMowJob`, never `!isLeafCleanup`, so no non-mow job is counted as a mow.
 */

/** What a logged session was. */
export type SessionJob = 'mow' | 'leaf_cleanup' | 'pre_emergent';

/** How the leaves were handled. A cleanup may use more than one. */
export type LeafMethod = 'sweeper' | 'blower' | 'mulching_mower';

export const SESSION_JOBS: readonly { value: SessionJob; label: string }[] = [
  { value: 'mow', label: 'Mow' },
  { value: 'leaf_cleanup', label: 'Leaf cleanup' },
  { value: 'pre_emergent', label: 'Pre-emergent' },
];

/** Canonical method order, with display labels. */
export const LEAF_METHODS: readonly { value: LeafMethod; label: string }[] = [
  { value: 'sweeper', label: 'Sweeper' },
  { value: 'blower', label: 'Blower' },
  { value: 'mulching_mower', label: 'Mulching mower' },
];

const METHOD_ORDER: LeafMethod[] = LEAF_METHODS.map((m) => m.value);

export const LEAF_CLEANUP_LABEL = 'Leaf cleanup';
export const PRE_EMERGENT_LABEL = 'Pre-emergent';

/** The minimal shape these helpers need from a stored record. */
export interface JobRecord {
  job?: unknown;
  leafMethods?: unknown;
}

/**
 * The job of a stored record. Tolerant read: only the exact stored values
 * `'leaf_cleanup'` and `'pre_emergent'` name a job; absent, `'mow'`, or
 * anything malformed reads as a mow (every record before v16 is one).
 */
export function sessionJob(record: JobRecord): SessionJob {
  if (record.job === 'leaf_cleanup') return 'leaf_cleanup';
  if (record.job === 'pre_emergent') return 'pre_emergent';
  return 'mow';
}

/** Whether a session counts as a mow (mow count, cadence, area mowed, pace, HOC, tools). */
export function isMowJob(record: JobRecord): boolean {
  return sessionJob(record) === 'mow';
}

export function isLeafCleanup(record: JobRecord): boolean {
  return sessionJob(record) === 'leaf_cleanup';
}

export function isPreEmergent(record: JobRecord): boolean {
  return sessionJob(record) === 'pre_emergent';
}

/** The job as a noun in copy: `mow`, `leaf cleanup`, `pre-emergent`. */
export function jobNoun(job: SessionJob): string {
  if (job === 'leaf_cleanup') return 'leaf cleanup';
  if (job === 'pre_emergent') return 'pre-emergent';
  return 'mow';
}

/** The job as a capitalized noun: `Mow`, `Leaf cleanup`, `Pre-emergent`. */
export function jobTitle(job: SessionJob): string {
  const noun = jobNoun(job);
  return noun.charAt(0).toUpperCase() + noun.slice(1);
}

export function leafMethodLabel(method: LeafMethod): string {
  return LEAF_METHODS.find((m) => m.value === method)?.label ?? method;
}

/**
 * Normalize leaf methods for storage and for tolerant reads: dedupe, force
 * canonical order, drop any value that is not a known method (or a non-array
 * altogether), and treat an empty result as "none" (undefined) so a record
 * never stores an empty array.
 */
export function normalizeLeafMethods(methods: unknown): LeafMethod[] | undefined {
  if (!Array.isArray(methods)) return undefined;
  const set = new Set<unknown>(methods);
  const ordered = METHOD_ORDER.filter((m) => set.has(m));
  return ordered.length > 0 ? ordered : undefined;
}

/** The methods of a stored record, tolerant; [] for a mow or when none recorded. */
export function leafMethodsOf(record: JobRecord): LeafMethod[] {
  if (!isLeafCleanup(record)) return [];
  return normalizeLeafMethods(record.leafMethods) ?? [];
}

/**
 * The information pills for a leaf cleanup in the log: the job, then each
 * method. [] for a mow (its pills are its tools).
 */
export function leafCleanupBadgeLabels(record: JobRecord): string[] {
  if (!isLeafCleanup(record)) return [];
  return [LEAF_CLEANUP_LABEL, ...leafMethodsOf(record).map(leafMethodLabel)];
}
