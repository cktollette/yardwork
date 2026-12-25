import { act, create } from 'react-test-renderer';
import type { Zone } from '../mow/models';
import type { SeasonRecap } from '../stats/seasonRecap';
import MowShareCard from './MowShareCard';
import { buildSeasonRecapModel } from './seasonRecapModel';

const SQUARE = [
  [-96.8, 32.8],
  [-96.7999, 32.8],
  [-96.7999, 32.8001],
  [-96.8, 32.8001],
] as Zone['vertices'];
const ZONES = [
  { id: 'z1', vertices: SQUARE },
  { id: 'z2', vertices: SQUARE.map(([x, y]) => [x + 0.0002, y]) },
] as Zone[];

const RECAP: SeasonRecap = {
  year: 2026,
  mows: 18,
  hours: 42.5,
  sqFtMowed: 186_000,
  longestStreakWeeks: 9,
  firstMowAt: new Date(2026, 2, 14, 9).getTime(),
  lastMowAt: new Date(2026, 10, 30, 9).getTime(),
};

describe('buildSeasonRecapModel', () => {
  it('fills the no-photo card with the season', () => {
    const model = buildSeasonRecapModel(RECAP, ZONES);
    expect(model).toEqual({
      kind: 'season_recap',
      sheetTitle: 'Share your season',
      dateLabel: '2026 SEASON',
      eyebrow: 'MOWS IN 2026',
      heroValue: '18',
      heroUnit: 'mows',
      stats: [
        { value: '42.5', label: 'hours' },
        { value: '186,000', label: 'sq ft mowed' },
        { value: '9', label: 'weeks in a row' },
      ],
      footerLabel: 'Mar 14 - Nov 30',
      artZones: ZONES.map((z) => ({ id: z.id, vertices: z.vertices })),
      backgroundPhotoUri: null,
    });
    expect(/[^\x00-\x7F]/.test(JSON.stringify(model))).toBe(false);
  });

  it('the spec example: one 36 minute mow on a 6,200 sq ft lawn', () => {
    const day = new Date(2026, 5, 2, 9).getTime();
    const model = buildSeasonRecapModel(
      { ...RECAP, mows: 1, hours: 0.6, sqFtMowed: 6200, longestStreakWeeks: 1, firstMowAt: day, lastMowAt: day },
      ZONES,
    );
    expect(model.heroValue).toBe('1');
    expect(model.heroUnit).toBe('mow');
    expect(model.stats).toEqual([
      { value: '36', label: 'minutes' },
      { value: '6,200', label: 'sq ft mowed' },
      { value: '1', label: 'week in a row' },
    ]);
    expect(model.footerLabel).toBe('Jun 2');
  });

  it('no lawn drops the sq ft cell and the art; compact from a million', () => {
    const noLawn = buildSeasonRecapModel({ ...RECAP, sqFtMowed: null }, []);
    expect(noLawn.stats.map((c) => c.label)).toEqual(['hours', 'weeks in a row']);
    expect(noLawn.artZones).toEqual([]);
    expect(buildSeasonRecapModel({ ...RECAP, sqFtMowed: 1_240_000 }, ZONES).stats[1].value).toBe(
      '1.2M',
    );
  });

  it('leaves zones without usable vertices out of the art', () => {
    const broken = [
      ...ZONES,
      { id: 'z3', vertices: undefined },
      { id: 'z4', vertices: [] },
    ] as unknown as Zone[];
    expect(buildSeasonRecapModel(RECAP, broken).artZones.map((z) => z.id)).toEqual(['z1', 'z2']);
  });

  it('renders on the share card', () => {
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<MowShareCard model={buildSeasonRecapModel(RECAP, ZONES)} />);
    });
    const out = JSON.stringify(tree.toJSON());
    for (const s of ['2026 SEASON', 'MOWS IN 2026', '"18"', '" mows"', '186,000', 'Mar 14 - Nov 30']) {
      expect(out).toContain(s);
    }
  });
});
