/**
 * A pre-emergent is a third job (docs/design/pre-emergent.md, section 1). It
 * counts toward the week streak, hours, distance, and the chart, and is never
 * a mow. One check per consumer on the spec's audit list.
 */
import { mowSavedProperties } from '../analytics/events';
import { buildShareCardModel, perMowSqFtPerMinute } from '../share/shareCardModel';
import { deriveStats } from '../stats/deriveStats';
import { deriveSeasonRecap } from '../stats/seasonRecap';
import { applyMowEdit } from './editMow';
import {
  isLeafCleanup,
  isMowJob,
  isPreEmergent,
  jobNoun,
  jobTitle,
  sessionJob,
  SESSION_JOBS,
} from './job';
import { buildLogCard, monthCountLabel } from './logFeed';
import type { Mow, Zone } from './models';
import { buildMowDetailModel } from './mowDetailModel';
import { buildMowSavedModel } from './mowSavedModel';
import { shortMowConfirmationTitle } from './mowValidation';
import { sessionBadgeLabels } from './tools';

const DAY = 86_400_000;
// Wednesday 2026-12-09 18:00 UTC.
const NOW = Date.UTC(2026, 11, 9, 18);
const SQUARE: [number, number][] = [
  [-97, 32.9],
  [-96.999, 32.9],
  [-96.999, 32.901],
  [-97, 32.901],
  [-97, 32.9],
];
const ZONES: Zone[] = [{ id: 'z1', name: 'Front', vertices: SQUARE, areaSqFt: 6200 } as Zone];

function session(id: string, startedAt: number, extra: Partial<Mow> = {}): Mow {
  return {
    id,
    propertyId: 'p1',
    startedAt,
    endedAt: startedAt + 40 * 60_000,
    durationSeconds: 40 * 60,
    ...extra,
  };
}

const PRE: Mow = session('pre', NOW - 1 * DAY, {
  job: 'pre_emergent',
  preEmergent: { product: 'Prodiamine', rate: { value: 0.37, unit: 'oz_per_k' }, wateredIn: true },
  activity: { steps: 3200, distanceMi: 1.4 } as Mow['activity'],
  weather: { tempF: 58, condition: 'Clear' } as Mow['weather'],
});

describe('the job', () => {
  it('reads only the exact stored value as a pre-emergent', () => {
    expect(sessionJob({ job: 'pre_emergent' })).toBe('pre_emergent');
    expect(sessionJob({ job: 'Pre_emergent' })).toBe('mow');
    expect(isPreEmergent(PRE)).toBe(true);
    expect(isMowJob(PRE)).toBe(false);
    expect(isLeafCleanup(PRE)).toBe(false);
  });

  it('is the third chip, and names itself in copy', () => {
    expect(SESSION_JOBS.map((j) => j.label)).toEqual(['Mow', 'Leaf cleanup', 'Pre-emergent']);
    expect(jobNoun('pre_emergent')).toBe('pre-emergent');
    expect(jobTitle('pre_emergent')).toBe('Pre-emergent');
    expect(jobTitle('leaf_cleanup')).toBe('Leaf cleanup');
  });
});

describe('stats: a pre-emergent counts toward the streak and hours, never as a mow', () => {
  const mow = session('m', NOW - 8 * DAY, { hocInches: 2, toolTypes: ['mower'] });
  // A stray HOC and tool on the pre-emergent (a malformed record) must not count.
  const all = [{ ...PRE, hocInches: 3, toolTypes: ['mower' as const] }, mow].map((s) => ({
    ...s,
    coveredAreaSqFt: 6200,
  }));
  const stats = deriveStats(all, { areaSqFt: 6200, now: NOW });

  it('deriveStats: out of the mow count, area, pace, HOC, and tools; in hours, streak, miles', () => {
    expect(stats.lifetimeMows).toBe(1);
    expect(stats.lifetimeAreaSqFt).toBe(6200);
    expect(stats.mowsWithHoc).toBe(1);
    expect(stats.mowsWithTool).toBe(1);
    expect(stats.lifetimeHours).toBeCloseTo(80 / 60);
    // A December pre-emergent is not a season opener (only January to June
    // opens it, D-119), so the streak runs on through it.
    expect(stats.currentStreakWeeks).toBe(2);
    expect(stats.longestStreakWeeks).toBe(2);
    // An explicit cut at its start still restarts the streak at its week.
    const cut = deriveStats(all, { areaSqFt: 6200, now: NOW, seasonOpenAt: PRE.startedAt });
    expect(cut.currentStreakWeeks).toBe(1);
    expect(cut.longestStreakWeeks).toBe(2);
    expect(stats.lifetimeDistanceMi).toBeCloseTo(1.4);
  });

  it('pace: none, so it never sets or earns a best pace', () => {
    expect(perMowSqFtPerMinute(PRE, ZONES)).toBeNull();
  });

  it('Season Recap: not a mow (count and dates), but its hours count', () => {
    const recap = deriveSeasonRecap([PRE, mow], ZONES, NOW);
    expect(recap?.mows).toBe(1);
    expect(recap?.firstMowAt).toBe(mow.startedAt);
    expect(recap?.lastMowAt).toBe(mow.startedAt);
    expect(recap?.hours).toBeCloseTo(80 / 60);
  });

  it('a season of only pre-emergents has no recap (no mow)', () => {
    expect(deriveSeasonRecap([PRE], ZONES, NOW)).toBeNull();
  });
});

describe('Log', () => {
  it('counts pre-emergents on their own, after leaf cleanups', () => {
    const leaf = session('l', NOW - 2 * DAY, { job: 'leaf_cleanup' });
    const m = session('m', NOW - 3 * DAY);
    expect(monthCountLabel([PRE, leaf, m, session('m2', NOW - 4 * DAY)])).toBe(
      '2 mows - 1 leaf cleanup - 1 pre-emergent',
    );
    expect(monthCountLabel([PRE, { ...PRE, id: 'pre2' }])).toBe('2 pre-emergents');
  });

  it('a card names the job and shows product, rate, and watered in as pills', () => {
    const card = buildLogCard(PRE, ZONES);
    expect(card.jobLabel).toBe('Pre-emergent');
    expect(card.stats.map((s) => s.label)).toEqual(['time', 'sq ft', 'miles']);
    expect(card.pills).toEqual(['Prodiamine', '0.37 oz / 1,000 sq ft', 'Watered in']);
    expect(card.accessibilityLabel.startsWith('Pre-emergent, ')).toBe(true);
  });

  it('watered in shows only when answered yes; a stray HOC or tool never shows', () => {
    const card = buildLogCard(
      { ...PRE, hocInches: 2, toolTypes: ['mower'], preEmergent: { wateredIn: false } },
      ZONES,
    );
    expect(card.pills).toEqual([]);
    expect(sessionBadgeLabels({ ...PRE, toolTypes: ['mower'] })).toEqual([]);
  });
});

describe('Mow detail', () => {
  it('eyebrow, sq ft only, steps and miles, the rows in order, and the share label', () => {
    const model = buildMowDetailModel({ ...PRE, clippingBags: 3, hocInches: 2 }, ZONES);
    expect(model.eyebrow).toBe('PRE-EMERGENT TIME');
    expect(model.lawnCells.map((c) => c.label)).toEqual(['sq ft']);
    expect(model.effortCells.map((c) => c.label)).toEqual(['steps', 'miles']);
    expect(model.jobRows).toEqual([
      { label: 'Product', value: 'Prodiamine' },
      { label: 'Rate', value: '0.37 oz / 1,000 sq ft' },
      { label: 'Watered in', value: 'Yes' },
    ]);
    expect(model.tools).toEqual([]);
    expect(model.shareLabel).toBe('Share pre-emergent');
    expect(model.noun).toBe('pre-emergent');
  });

  it('drops a row with nothing recorded, and reads No when answered no', () => {
    const model = buildMowDetailModel({ ...PRE, preEmergent: { wateredIn: false } }, ZONES);
    expect(model.jobRows).toEqual([{ label: 'Watered in', value: 'No' }]);
    expect(buildMowDetailModel({ ...PRE, preEmergent: undefined }, ZONES).jobRows).toEqual([]);
  });
});

describe('Mow saved', () => {
  it('title, share label, time / sq ft / miles, and no best pace', () => {
    const others = [1, 2, 3, 4].map((w) => session(`m${w}`, NOW - w * 7 * DAY));
    // An earlier pre-emergent this year is the season opener, so PRE is not.
    const opener = session('opener', Date.UTC(2026, 2, 5), { job: 'pre_emergent' });
    const model = buildMowSavedModel(PRE, [PRE, ...others, opener], ZONES, NOW);
    expect(model.title).toBe('Pre-emergent saved');
    expect(model.shareLabel).toBe('Share pre-emergent');
    expect(model.cells.map((c) => c.label)).toEqual(['time', 'sq ft', 'miles']);
    expect(model.bestPaceLabel).toBeNull();
  });

  it('at a 0 streak the line does not say mow', () => {
    const old = { ...PRE, startedAt: NOW - 60 * DAY, endedAt: NOW - 60 * DAY + 1 };
    const opener = session('opener', Date.UTC(2026, 2, 5), { job: 'pre_emergent' });
    expect(buildMowSavedModel(old, [old, opener], ZONES, NOW).line).toBe(
      'Logged. Log a session this week to start a streak.',
    );
  });
});

describe('share card', () => {
  it('with a lawn: PRE-EMERGENT over the sq ft; time and temp; product and rate in the footer', () => {
    const model = buildShareCardModel(PRE, ZONES);
    expect(model.sheetTitle).toBe('Share pre-emergent');
    expect(model.eyebrow).toBe('PRE-EMERGENT');
    expect([model.heroValue, model.heroUnit]).toEqual(['6,200', 'sq ft']);
    expect(model.stats).toEqual([
      { value: '40:00', label: 'time' },
      { value: '58F', label: 'temp' },
    ]);
    expect(model.footerLabel).toBe('Prodiamine - 0.37 oz / 1,000 sq ft');
  });

  it('with no lawn: PRE-EMERGENT TIME over the duration, temp only', () => {
    const model = buildShareCardModel(PRE, []);
    expect(model.eyebrow).toBe('PRE-EMERGENT TIME');
    expect([model.heroValue, model.heroUnit]).toEqual(['40:00', null]);
    expect(model.stats.map((s) => s.label)).toEqual(['temp']);
  });

  it('with no product or rate the footer is empty', () => {
    expect(
      buildShareCardModel({ ...PRE, preEmergent: { wateredIn: true } }, ZONES).footerLabel,
    ).toBeNull();
  });
});

describe('editing the job', () => {
  it('to a pre-emergent drops HOC, tools, bags, and methods', () => {
    const mow = session('m', NOW, { hocInches: 2, toolTypes: ['mower'], clippingBags: 2 });
    const next = applyMowEdit(mow, {
      job: 'pre_emergent',
      preEmergent: { product: 'Barricade' },
    });
    expect(next.job).toBe('pre_emergent');
    expect(next.preEmergent).toEqual({ product: 'Barricade' });
    for (const key of ['hocInches', 'toolTypes', 'clippingBags', 'leafMethods'] as const) {
      expect(key in next).toBe(false);
    }
  });

  it('leaving a pre-emergent drops its details', () => {
    expect('preEmergent' in applyMowEdit(PRE, { job: 'mow' })).toBe(false);
    const leaf = applyMowEdit(PRE, { job: 'leaf_cleanup' });
    expect(leaf.job).toBe('leaf_cleanup');
    expect('preEmergent' in leaf).toBe(false);
  });

  it('sets, normalizes, and clears the details', () => {
    expect(applyMowEdit(PRE, { preEmergent: { product: ' Dimension ' } }).preEmergent).toEqual({
      product: 'Dimension',
    });
    expect('preEmergent' in applyMowEdit(PRE, { preEmergent: undefined })).toBe(false);
    expect('preEmergent' in applyMowEdit(PRE, { preEmergent: {} })).toBe(false);
  });
});

describe('analytics and copy', () => {
  it('mow_saved sends the job only: never the product, rate, or watered in', () => {
    const props = mowSavedProperties({ ...PRE, hocInches: 2, toolTypes: ['mower'] });
    expect(props).toEqual({
      job: 'pre_emergent',
      has_photo: false,
      tool_count: 0,
      has_hoc: false,
      has_notes: false,
    });
    expect(JSON.stringify(props)).not.toMatch(/Prodiamine|0\.37|oz/);
  });

  it('the short-session confirm names the pre-emergent', () => {
    expect(shortMowConfirmationTitle(100, 100, 'pre_emergent')).toBe(
      'That was quick - save this 1m 40s pre-emergent?',
    );
    expect(shortMowConfirmationTitle(100, 3600, 'pre_emergent')).toBe(
      'You were paused for most of this one. Save 1 minute of pre-emergent?',
    );
  });
});
