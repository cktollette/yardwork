import { equipmentRepository } from '../equipment/asyncStorageRepositories';
import { loadGrowthCache } from '../growth/growthCache';
import { mowRepository, propertyRepository } from '../mow/asyncStorageRepositories';
import {
  computeChecklist,
  type ChecklistEquipment,
  type ChecklistItem,
  type ChecklistMow,
} from './checklist';
import type { GrowthZone } from '../growth/growth';

function devLog(message: string): void {
  if (__DEV__) console.warn(`[checklist] ${message}`);
}

/** A read that fails is dev-logged and reads as `fallback`, so its rules stay quiet. */
async function orElse<T>(read: () => Promise<T>, fallback: T, what: string): Promise<T> {
  try {
    return await read();
  } catch (e) {
    devLog(`could not read ${what}, its rules stay quiet: ${String(e)}`);
    return fallback;
  }
}

/**
 * The Smart checklists items for a mow that just started (D-117): reads the
 * log, the lawn, the Garage, and the grass growth cache (never the network),
 * then runs the rules. The log is read here, not taken from the screen, so a
 * mow saved moments before Start (and the checks on it) always counts.
 * Never throws: a failed read keeps the rules that need it quiet.
 */
export async function loadChecklist(input: {
  now: number;
  hocInches: number | null | undefined;
  max: number;
}): Promise<ChecklistItem[]> {
  const [mows, zones, equipment, cache] = await Promise.all([
    orElse<ChecklistMow[]>(() => mowRepository.listMows(), [], 'the log'),
    orElse<GrowthZone[]>(
      async () => (await propertyRepository.getOrCreateDefault()).zones,
      [],
      'the lawn',
    ),
    orElse<ChecklistEquipment[]>(() => equipmentRepository.list(), [], 'the Garage'),
    orElse(() => loadGrowthCache(), null, 'the weather cache'),
  ]);
  return computeChecklist({
    now: input.now,
    mows,
    zones,
    days: cache?.days ?? null,
    fetchedAt: cache?.fetchedAt ?? null,
    hocInches: input.hocInches,
    equipment,
    max: input.max,
  });
}
