import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The first-run record (D-129, docs/design/first-run.md): written once when
 * the flow closes, so it never shows again. Versioned envelope
 * `{ v: 1, finishedAt, outcome, goal?, pendingGrassType? }`, additive.
 *
 * `pendingGrassType` holds a grass type chosen in the flow when no lawn was
 * traced; the property repository writes it to the first zone saved later and
 * clears it, so nothing the user tapped is lost.
 */

export const FIRST_RUN_KEY = '@yardwork/first-run';
const VERSION = 1;

export type FirstRunGoal = 'schedule' | 'weeds' | 'numbers' | 'healthy';
const GOALS: readonly string[] = ['schedule', 'weeds', 'numbers', 'healthy'];

export interface FirstRunRecord {
  finishedAt: number;
  outcome: 'done' | 'skipped';
  goal?: FirstRunGoal;
  pendingGrassType?: string;
}

function devWarn(message: string): void {
  if (__DEV__) console.warn(`[first-run] ${message}`);
}

function parse(raw: string): FirstRunRecord | null {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== 'object' || parsed === null) return null;
  const r = parsed as Record<string, unknown>;
  if (r.v !== VERSION) return null;
  if (typeof r.finishedAt !== 'number' || !Number.isFinite(r.finishedAt)) return null;
  if (r.outcome !== 'done' && r.outcome !== 'skipped') return null;
  const record: FirstRunRecord = { finishedAt: r.finishedAt, outcome: r.outcome };
  if (typeof r.goal === 'string' && GOALS.includes(r.goal)) record.goal = r.goal as FirstRunGoal;
  if (typeof r.pendingGrassType === 'string' && r.pendingGrassType.length > 0) {
    record.pendingGrassType = r.pendingGrassType;
  }
  return record;
}

/**
 * Whether a first-run record exists. Throws when storage cannot be read, so
 * the gate can treat a failed read as "do not show". A present but malformed
 * value still counts as present (dev-logged): the flow has run before.
 */
export async function firstRunRecordExists(): Promise<boolean> {
  const raw = await AsyncStorage.getItem(FIRST_RUN_KEY);
  if (raw === null) return false;
  try {
    if (parse(raw) === null) devWarn(`kept a malformed ${FIRST_RUN_KEY} as present`);
  } catch {
    devWarn(`kept an unparseable ${FIRST_RUN_KEY} as present`);
  }
  return true;
}

/** The record, or null when absent, malformed, or unreadable (dev-logged). */
export async function readFirstRunRecord(): Promise<FirstRunRecord | null> {
  try {
    const raw = await AsyncStorage.getItem(FIRST_RUN_KEY);
    if (raw === null) return null;
    const record = parse(raw);
    if (record === null) devWarn(`dropped a malformed ${FIRST_RUN_KEY}`);
    return record;
  } catch (e) {
    devWarn(`could not read ${FIRST_RUN_KEY}: ${String(e)}`);
    return null;
  }
}

/** Write the record. A failure is dev-logged: the flow still closes (spec section 5). */
export async function writeFirstRunRecord(record: FirstRunRecord): Promise<void> {
  try {
    await AsyncStorage.setItem(FIRST_RUN_KEY, JSON.stringify({ v: VERSION, ...record }));
  } catch (e) {
    devWarn(`could not write ${FIRST_RUN_KEY}: ${String(e)}`);
  }
}

/** The grass type waiting for the first zone, or undefined. */
export async function readPendingGrassType(): Promise<string | undefined> {
  return (await readFirstRunRecord())?.pendingGrassType;
}

/** Clear the waiting grass type once a zone has it. */
export async function clearPendingGrassType(): Promise<void> {
  const record = await readFirstRunRecord();
  if (!record?.pendingGrassType) return;
  const { pendingGrassType: _used, ...rest } = record;
  await writeFirstRunRecord(rest);
}
