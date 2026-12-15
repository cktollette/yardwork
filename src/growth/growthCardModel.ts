import { isMowJob } from '../mow/job';
import type { GrassGrowthWeather } from './useGrassGrowth';
import {
  computeGrowth,
  daysBetween,
  lawnGrassClass,
  localDayKey,
  type GrowthMow,
  type GrowthZone,
} from './growth';

/**
 * What Home's GRASS GROWTH card shows (docs/design/grass-growth.md, section 3),
 * as plain data so every row of the state table is testable without rendering.
 */
export type GrowthCardModel = {
  /** `since Dec 5`, or null when there is nothing to count from. */
  since: string | null;
  /** `4.8`, `--` while loading, or null when no count shows. */
  count: string | null;
  countMuted: boolean;
  /** A 0 to 1 bar, the Learning gate, or nothing. */
  meter: { kind: 'bar'; fraction: number } | { kind: 'gate'; done: number } | null;
  status:
    | { kind: 'text'; text: string; tone: 'secondary' | 'primary' }
    | { kind: 'link'; text: string; to: 'lawn' | 'drawLawn' }
    | { kind: 'retry'; text: string }
    | null;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** `Dec 5` from a `YYYY-MM-DD` day key. */
export function formatDayKey(day: string): string {
  const [, m, d] = day.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

function weekdayOf(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

const oneDecimal = (n: number) => n.toFixed(1);

export const GROWTH_INFO_TITLE = 'Growing days';
export const GROWTH_INFO_BODY =
  'One growing day is a day of ideal growing weather for your grass type. Cool or very hot ' +
  'days count for less. Your usual is how many growing days you let pass between mows.';

export function growthCardModel(input: {
  weather: GrassGrowthWeather;
  zones: readonly GrowthZone[];
  mows: readonly GrowthMow[];
  now: number;
}): GrowthCardModel {
  const { weather, zones, mows, now } = input;
  const empty: GrowthCardModel = { since: null, count: null, countMuted: false, meter: null, status: null };
  const lastMow = mows
    .filter((m) => isMowJob(m) && Number.isFinite(m.startedAt))
    .reduce<GrowthMow | null>((a, m) => (a === null || m.startedAt > a.startedAt ? m : a), null);
  const since = lastMow ? `since ${formatDayKey(localDayKey(lastMow.startedAt))}` : null;

  if (lawnGrassClass(zones) === null) {
    return zones.length === 0
      ? { ...empty, status: { kind: 'link', text: 'Draw your lawn to see grass growth', to: 'drawLawn' } }
      : { ...empty, status: { kind: 'link', text: 'Set a grass type to see grass growth', to: 'lawn' } };
  }
  if (weather.phase === 'noCoordinate') {
    return { ...empty, status: { kind: 'link', text: 'Draw your lawn to see grass growth', to: 'drawLawn' } };
  }
  if (weather.phase === 'loading') return { ...empty, since, count: '--', countMuted: true };
  const failedNoCache: GrowthCardModel = {
    ...empty,
    since,
    status: { kind: 'retry', text: 'Could not load the weather.' },
  };
  if (weather.phase === 'failed') return failedNoCache;

  const result = computeGrowth({ days: weather.cache.days, zones, mows, now });
  if (result.kind === 'noMows') return empty;
  if (result.kind !== 'ready') return failedNoCache;

  const model: GrowthCardModel = {
    // A count that starts at the oldest weather day (not the day after a mow)
    // says so: that day itself is counted.
    since:
      result.countingSince !== null
        ? `counting since ${formatDayKey(result.countingSince)}`
        : `since ${formatDayKey(result.lastMowDay)}`,
    count: oneDecimal(result.growingDays),
    countMuted: false,
    meter: null,
    status: null,
  };
  if (result.dormant) {
    model.status = {
      kind: 'text',
      text: 'Grass is dormant - growth has stalled this week',
      tone: 'secondary',
    };
  } else if (result.usual === null) {
    const left = 3 - result.qualifyingIntervals;
    model.meter = { kind: 'gate', done: result.qualifyingIntervals };
    model.status = {
      kind: 'text',
      text: `Log ${left} more ${left === 1 ? 'mow' : 'mows'} to learn your pace`,
      tone: 'secondary',
    };
  } else {
    const usual = result.usual;
    model.meter = { kind: 'bar', fraction: Math.min(1, result.growingDays / usual) };
    const due = result.due;
    if (due?.kind === 'today') model.status = { kind: 'text', text: 'Due today', tone: 'primary' };
    else if (due?.kind === 'now') {
      model.status = {
        kind: 'text',
        text: `Due now - ${oneDecimal(due.pastBy)} past your usual`,
        tone: 'primary',
      };
    } else if (due?.kind === 'on') {
      const ahead = daysBetween(localDayKey(now), due.date);
      const when = ahead <= 6 ? weekdayOf(due.date) : formatDayKey(due.date);
      model.status = {
        kind: 'text',
        text: `Due about ${when} - you usually mow at ${oneDecimal(usual)}`,
        tone: 'secondary',
      };
    } else if (due?.kind === 'beyond') {
      model.status = { kind: 'text', text: 'Not due for 2+ weeks', tone: 'secondary' };
    }
  }
  if (weather.failed) {
    // Cached values after a failed fetch always say when they are from.
    const updated = `updated ${formatDayKey(localDayKey(weather.cache.fetchedAt))}`;
    model.status =
      model.status?.kind === 'text'
        ? { ...model.status, text: `${model.status.text} - ${updated}` }
        : { kind: 'text', text: `Updated ${updated.slice('updated '.length)}`, tone: 'secondary' };
  }
  return model;
}
