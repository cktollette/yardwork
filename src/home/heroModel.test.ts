import {
  heroStatusLine,
  lastSessionLines,
  localDaysAgo,
  seasonHeroStats,
  sessionHeroLabel,
  sessionHeroStats,
} from './heroModel';
import { SEASON_LABEL_AT, SEASON_SCRIM } from './SeasonHero';

// Jest runs in America/Chicago. Monday Dec 7 2026, 8 AM.
const NOW = new Date(2026, 11, 7, 8).getTime();
const at = (d: number, h = 18) => new Date(2026, 11, d, h).getTime();

describe('sessionHeroLabel', () => {
  it('today, yesterday, a weekday within 6 days, then the date', () => {
    expect(sessionHeroLabel('mow', at(7, 6), NOW)).toBe('Mowed today');
    expect(sessionHeroLabel('mow', at(6, 23), NOW)).toBe('Mowed yesterday');
    expect(sessionHeroLabel('mow', at(5), NOW)).toBe('Mowed Sat');
    expect(sessionHeroLabel('mow', at(1), NOW)).toBe('Mowed Tue');
    expect(sessionHeroLabel('mow', new Date(2026, 10, 30, 12).getTime(), NOW)).toBe('Last mow - Nov 30');
  });

  it('names a leaf cleanup and a pre-emergent', () => {
    expect(sessionHeroLabel('leaf_cleanup', at(7, 6), NOW)).toBe('Leaves cleared today');
    expect(sessionHeroLabel('leaf_cleanup', at(1, 12) - 10 * 86_400_000, NOW)).toBe(
      'Last leaf cleanup - Nov 21',
    );
    expect(sessionHeroLabel('pre_emergent', at(6), NOW)).toBe('Pre-emergent down yesterday');
    expect(sessionHeroLabel('pre_emergent', at(1, 12) - 20 * 86_400_000, NOW)).toBe(
      'Last pre-emergent - Nov 11',
    );
  });

  it('counts calendar days, not 24-hour spans, across the DST change', () => {
    // Nov 1 2026 is the fall-back day; Oct 31 23:30 to Nov 2 00:30 is 2 days.
    const nov2 = new Date(2026, 10, 2, 0, 30).getTime();
    expect(localDaysAgo(new Date(2026, 9, 31, 23, 30).getTime(), nov2)).toBe(2);
  });

  it('a session dated after now (a clock change) reads as a date', () => {
    expect(sessionHeroLabel('mow', at(9), NOW)).toBe('Last mow - Dec 9');
  });
});

describe('sessionHeroStats', () => {
  it('the first three the session has: sq ft, height, bags, steps', () => {
    expect(
      sessionHeroStats({
        coveredSqFt: 2503.4,
        hocInches: 2.5,
        clippingBags: 1,
        activity: { steps: 4120, distanceMi: 1, capturedAt: '' },
      }),
    ).toEqual([
      { value: '2,503', label: 'sq ft' },
      { value: '2.5"', label: 'height' },
      { value: '1', label: 'bag' },
    ]);
  });

  it('skips what is missing; zero bags is a real answer; none is an empty list', () => {
    expect(
      sessionHeroStats({ coveredSqFt: 0, clippingBags: 0, activity: { steps: 900, distanceMi: 0, capturedAt: '' } }),
    ).toEqual([
      { value: '0', label: 'bags' },
      { value: '900', label: 'steps' },
    ]);
    expect(sessionHeroStats({ coveredSqFt: Number.NaN })).toEqual([]);
  });
});

describe('heroStatusLine', () => {
  it('says nothing in the good state', () => {
    expect(heroStatusLine('mowedThisWeek')).toBeNull();
    expect(heroStatusLine('inProgress')).toBe('Mowing now');
    expect(heroStatusLine('streakAtRisk')).toBe('Mow to keep your streak');
    expect(heroStatusLine('onHold')).toBe('Streak on hold for winter');
    expect(heroStatusLine('streakLapsed')).toBe('Start a new streak');
  });
});

describe('seasonHeroStats', () => {
  it('hours, sq ft and the longest streak', () => {
    expect(seasonHeroStats({ hours: 21.4, sqFtMowed: 86_800, longestStreakWeeks: 6 })).toEqual([
      expect.objectContaining({ label: 'hours' }),
      { value: '86,800', label: 'sq ft' },
      { value: '6', label: 'week streak' },
    ]);
  });

  it('drops sq ft with no lawn or none mowed', () => {
    for (const sqFtMowed of [null, 0]) {
      const labels = seasonHeroStats({ hours: 2, sqFtMowed, longestStreakWeeks: 1 }).map(
        (s) => s.label,
      );
      expect(labels).not.toContain('sq ft');
      expect(labels).toContain('week streak');
    }
  });
});

describe('lastSessionLines', () => {
  const DEC_6 = new Date(2026, 11, 6, 9).getTime();
  it('names the job and joins the date and area', () => {
    expect(lastSessionLines('mow', DEC_6, 2503.4)).toEqual({
      label: 'Last mow',
      meta: 'Dec 6 - 2,503 sq ft',
    });
    expect(lastSessionLines('leaf_cleanup', DEC_6, 0).label).toBe('Last leaf cleanup');
  });

  it('the date alone with no area, zero or not a number', () => {
    expect(lastSessionLines('mow', DEC_6, 0).meta).toBe('Dec 6');
    expect(lastSessionLines('mow', DEC_6, Number.NaN).meta).toBe('Dec 6');
  });
});

describe('the Season hero scrim', () => {
  // Black scrim over a pure white photo, white text on top (WCAG relative luminance).
  const opacityAt = (y: number) => {
    const i = SEASON_SCRIM.findIndex((s) => s.at >= y);
    const b = SEASON_SCRIM[i];
    const a = SEASON_SCRIM[i - 1];
    return a.opacity + ((b.opacity - a.opacity) * (y - a.at)) / (b.at - a.at);
  };
  const contrastOnWhite = (opacity: number) => {
    const c = 1 - opacity;
    const lin = c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    return 1.05 / (lin + 0.05);
  };

  it('gives white text 4.5:1 from the label down to the bottom', () => {
    for (let y = SEASON_LABEL_AT; y <= 0.88; y += 0.01) {
      expect(contrastOnWhite(opacityAt(y))).toBeGreaterThanOrEqual(4.5);
    }
  });
});
