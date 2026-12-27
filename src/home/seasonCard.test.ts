import { seasonCardModel, SEASON_BAR_MIN_FRACTION } from './seasonCard';

const at = (m: number, d: number) => new Date(2027, m, d, 12).getTime();
const mow = (startedAt: number, durationSeconds = 3600, job?: 'leaf_cleanup' | 'pre_emergent') => ({
  startedAt,
  durationSeconds,
  ...(job ? { job } : {}),
});

describe('seasonCardModel (D-131)', () => {
  it('shows Mar 1 to Nov 30 only, once the year has a mow', () => {
    const sessions = [mow(at(3, 10))];
    expect(seasonCardModel(sessions, at(1, 28))).toBeNull();
    expect(seasonCardModel(sessions, at(11, 1))).toBeNull();
    expect(seasonCardModel([], at(5, 1))).toBeNull();
    expect(seasonCardModel(sessions, at(5, 1))).toMatchObject({
      title: '2027 season',
      count: '1',
      unit: 'mow',
    });
  });

  it('counts mows of this year only, oldest first, with the hours', () => {
    const model = seasonCardModel(
      [
        mow(at(4, 2), 1800),
        mow(at(3, 1), 3600),
        mow(at(3, 5), 900, 'leaf_cleanup'),
        mow(new Date(2026, 9, 1).getTime(), 3600),
      ],
      at(5, 1),
    )!;
    expect(model.count).toBe('2');
    expect(model.unit).toBe('mows');
    expect(model.hours).toEqual({ value: '1.5', label: 'hours' });
    expect(model.bars).toEqual([1, 0.5]); // the April mow first, the latest last
    expect(model.trimmedLabel).toBeNull();
  });

  it('a short mow still gets the minimum bar', () => {
    const model = seasonCardModel([mow(at(3, 1), 3600), mow(at(3, 8), 60)], at(5, 1))!;
    expect(model.bars[1]).toBe(SEASON_BAR_MIN_FRACTION);
  });

  it('past 24 mows shows the latest 24 and says so', () => {
    const many = Array.from({ length: 30 }, (_, i) => mow(at(3, 1) + i * 86_400_000));
    const model = seasonCardModel(many, at(6, 1))!;
    expect(model.bars).toHaveLength(24);
    expect(model.count).toBe('30');
    expect(model.trimmedLabel).toBe('Last 24 mows');
  });
});
