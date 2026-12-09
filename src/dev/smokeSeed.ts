import type { EquipmentRepository } from '../equipment/repositories';
import type { MowRepository, PropertyRepository } from '../mow/repositories';
import type { NewMow, Position } from '../mow/models';

/**
 * Demo data for the automated UI smoke flows (`.maestro/`), so the digest's
 * screenshots show a lived-in app instead of empty states. Development only:
 * it runs when Metro was started with EXPO_PUBLIC_SMOKE_SEED=1 (see
 * `.github/workflows/smoke.yml`), and a release bundle never calls it.
 *
 * Writes go through the repositories like any other write, so the stored data
 * is exactly what the app itself would have saved. Seeds only an empty log, so
 * a second launch (or a real user's data) is never touched.
 */

const DAY = 86_400_000;
const WEEK = 7 * DAY;

/** A small DFW lot: an L-shaped front yard and a rectangular back yard. */
const FRONT: Position[] = [
  [-96.80045, 32.90010],
  [-96.79995, 32.90010],
  [-96.79995, 32.90022],
  [-96.80025, 32.90022],
  [-96.80025, 32.90040],
  [-96.80045, 32.90040],
];
const BACK: Position[] = [
  [-96.80045, 32.90052],
  [-96.79995, 32.90052],
  [-96.79995, 32.90078],
  [-96.80045, 32.90078],
];

export interface SmokeSeedRepos {
  mows: Pick<MowRepository, 'listMows' | 'saveMow' | 'attachWeather' | 'attachActivity'>;
  properties: Pick<PropertyRepository, 'getOrCreateDefault' | 'addZone'>;
  equipment: Pick<EquipmentRepository, 'list' | 'add'>;
}

/** Whether this bundle was started for the smoke flows. False in any release build. */
export function smokeSeedRequested(dev: boolean, flag: string | undefined): boolean {
  return dev && flag === '1';
}

/**
 * Saturday 9 am local, `weeksAgo` weeks before the latest Saturday morning
 * whose mow (and the leaf cleanup three hours before `now`) is already over.
 */
function saturdayMorning(now: number, weeksAgo: number): number {
  const d = new Date(now);
  d.setHours(9, 0, 0, 0);
  const back = (d.getDay() + 1) % 7; // days since Saturday
  let latest = d.getTime() - back * DAY;
  if (latest > now - 5 * 3_600_000) latest -= WEEK; // a Saturday that is today
  return latest - weeksAgo * WEEK;
}

/**
 * Seed the demo lawn, garage, and twelve weeks of sessions. Returns false and
 * writes nothing when the log already has a session.
 */
export async function seedSmokeData(repos: SmokeSeedRepos, now: number): Promise<boolean> {
  if ((await repos.mows.listMows()).length > 0) return false;

  let property = await repos.properties.getOrCreateDefault();
  // Only an empty lawn gets the demo zones, so a seed that failed partway and
  // runs again does not draw them twice.
  if (property.zones.length === 0) {
    await repos.properties.addZone(property.id, { name: 'Front', vertices: FRONT });
    property = await repos.properties.addZone(property.id, { name: 'Back', vertices: BACK });
  }
  const [front, back] = property.zones;

  if ((await repos.equipment.list()).length === 0) {
    await repos.equipment.add({
      type: 'mower',
      brand: 'Toro',
      model: 'Recycler 22',
      nickname: 'The Toro',
      powerSource: 'gas',
      driveType: 'self_propelled',
    });
    await repos.equipment.add({ type: 'trimmer', brand: 'EGO', powerSource: 'battery' });
    await repos.equipment.add({ type: 'blower', brand: 'EGO', powerSource: 'battery' });
  }

  // Oldest first, so ids and created order follow the calendar. One skipped
  // week (6 Saturdays back) keeps the chart honest; the latest session is a leaf
  // cleanup with bags, so the leaf cleanup screens have data.
  const weeks = [10, 9, 8, 7, 5, 4, 3, 2, 1, 0];
  const temps = [92, 95, 90, 88, 84, 80, 77, 72, 68, 64];
  for (const [i, weeksAgo] of weeks.entries()) {
    const startedAt = saturdayMorning(now, weeksAgo);
    const durationSeconds = 38 * 60 + i * 37;
    const input: NewMow = {
      propertyId: property.id,
      startedAt,
      endedAt: startedAt + durationSeconds * 1000,
      durationSeconds,
      hocInches: i < 6 ? 2.5 : 3,
      toolTypes: i % 3 === 0 ? ['mower', 'trimmer', 'blower'] : ['mower', 'trimmer'],
      ...(i === 4 ? { notes: 'Raised the deck for the heat. Edged the walk.' } : {}),
      ...(i === 7 ? { zoneIds: [front.id] } : {}),
    };
    const saved = await repos.mows.saveMow(input);
    await repos.mows.attachWeather(saved.id, {
      tempF: temps[i],
      condition: 'Clear',
      humidity: 48,
      capturedAt: new Date(startedAt).toISOString(),
    });
    await repos.mows.attachActivity(saved.id, {
      steps: 4200 + i * 55,
      distanceMi: 1.85 + i * 0.02,
      capturedAt: new Date(startedAt + durationSeconds * 1000).toISOString(),
    });
  }

  // Three hours ago, so the current week has a session and the streak ring
  // is full on Home, but never before this week's start (streak weeks start
  // Monday 00:00 UTC, see deriveStats), and always over before `now`.
  const weekStart = new Date(now);
  weekStart.setUTCHours(0, 1, 0, 0);
  weekStart.setUTCDate(weekStart.getUTCDate() - ((weekStart.getUTCDay() + 6) % 7));
  const leafStart = Math.max(now - 3 * 3_600_000, Math.min(weekStart.getTime(), now - 60_000));
  const leafSeconds = Math.max(60, Math.min(52 * 60, Math.floor((now - leafStart) / 1000)));
  await repos.mows.saveMow({
    propertyId: property.id,
    startedAt: leafStart,
    endedAt: leafStart + leafSeconds * 1000,
    durationSeconds: leafSeconds,
    job: 'leaf_cleanup',
    leafMethods: ['blower', 'mulching_mower'],
    clippingBags: 4,
    zoneIds: [front.id, back.id],
  });
  return true;
}
