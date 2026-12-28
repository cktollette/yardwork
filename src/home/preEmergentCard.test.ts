import { preEmergentCardModel, windowSpan } from './preEmergentCard';

const at = (y: number, m: number, d: number) => new Date(y, m, d, 12).getTime();
const base = { zone: '8a', hasOpener: false, permission: 'undetermined' as const, askedYear: null };

describe('preEmergentCardModel (D-131)', () => {
  it('from Dec 1 counts down to next year\'s window', () => {
    const m = preEmergentCardModel({ ...base, now: at(2026, 11, 1) })!;
    expect(m.phase).toBe('before');
    expect(m.days).toEqual({ value: '90', unit: 'days' });
    expect(m.dateLine).toBe('Opens Mar 1');
    expect(m.track.today).toBeCloseTo(0, 2);
    expect(m.trackStart).toBe('Dec 1');
    expect(m.trackEnd).toBe('Mar 1 - 25');
    expect(m.reminder).toBe('none'); // never asks in December, as the old row
    expect(m.opensMow).toBe(false);
  });

  it('this year\'s opener does not hide December\'s look ahead', () => {
    expect(preEmergentCardModel({ ...base, hasOpener: true, now: at(2026, 11, 10) })).not.toBeNull();
  });

  it('1 day reads singular', () => {
    expect(preEmergentCardModel({ ...base, now: at(2027, 1, 28) })!.days).toEqual({
      value: '1',
      unit: 'day',
    });
  });

  it('open: Open now and the close date, opens the Mow tab, no reminder line', () => {
    const m = preEmergentCardModel({ ...base, permission: 'granted', now: at(2027, 2, 5) })!;
    expect(m.phase).toBe('open');
    expect(m.word).toBe('Open now');
    expect(m.days).toBeNull();
    expect(m.dateLine).toBe('Closes Mar 25');
    expect(m.reminder).toBe('none');
    expect(m.opensMow).toBe(true);
    expect(m.track.today).toBeGreaterThan(m.track.opens);
  });

  it('past the close: Closed, until the open row ends, then nothing', () => {
    const m = preEmergentCardModel({ ...base, now: at(2027, 2, 30) })!;
    expect(m.phase).toBe('closed');
    expect(m.word).toBe('Closed');
    expect(m.dateLine).toBe('Closed Mar 25');
    expect(preEmergentCardModel({ ...base, now: at(2027, 3, 15) })).toBeNull();
  });

  it('nothing with an opener down this season, no zone, or zone 11 and up', () => {
    expect(preEmergentCardModel({ ...base, hasOpener: true, now: at(2027, 2, 5) })).toBeNull();
    expect(preEmergentCardModel({ ...base, zone: undefined, now: at(2027, 0, 5) })).toBeNull();
    expect(preEmergentCardModel({ ...base, zone: '11a', now: at(2027, 0, 5) })).toBeNull();
  });

  it('nothing in summer and fall', () => {
    expect(preEmergentCardModel({ ...base, now: at(2027, 6, 1) })).toBeNull();
    expect(preEmergentCardModel({ ...base, now: at(2027, 10, 30) })).toBeNull();
  });

  it('reminder: set when granted, none when denied or asked this year', () => {
    const now = at(2027, 0, 15);
    expect(preEmergentCardModel({ ...base, permission: 'granted', now })!.reminder).toBe('set');
    expect(preEmergentCardModel({ ...base, permission: 'denied', now })!.reminder).toBe('none');
    expect(preEmergentCardModel({ ...base, askedYear: 2027, now })!.reminder).toBe('none');
  });

  it('a b half opens a week earlier; spans across months read in full', () => {
    expect(preEmergentCardModel({ ...base, zone: '8b', now: at(2027, 0, 15) })!.dateLine).toBe(
      'Opens Feb 22',
    );
    expect(windowSpan(at(2027, 1, 22), at(2027, 2, 18))).toBe('Feb 22 - Mar 18');
  });
});

describe('preEmergentCardModel edges', () => {
  it('Nov 30 23:59 shows nothing; Dec 1 00:00 shows', () => {
    expect(preEmergentCardModel({ ...base, now: new Date(2026, 10, 30, 23, 59).getTime() })).toBeNull();
    expect(preEmergentCardModel({ ...base, now: new Date(2026, 11, 1, 0, 0).getTime() })).not.toBeNull();
  });

  it('the open row end: the last grace day shows, the next midnight does not', () => {
    const closes = new Date(2027, 2, 25);
    const lastDay = new Date(2027, 2, 25 + 14, 23, 59).getTime();
    const after = new Date(2027, 2, 25 + 15, 0, 0).getTime();
    expect(closes.getMonth()).toBe(2);
    expect(preEmergentCardModel({ ...base, now: lastDay })).not.toBeNull();
    expect(preEmergentCardModel({ ...base, now: after })).toBeNull();
  });

  it('counts whole days across the spring DST change', () => {
    // Zone 7a: the count from Mar 10 crosses Mar 14, 2027.
    const m = preEmergentCardModel({ ...base, zone: '7a', now: at(2027, 2, 10) })!;
    const opens = m.dateLine.replace('Opens ', '');
    const [mon, day] = opens.split(' ');
    const opensAt = new Date(2027, ['Mar', 'Apr'].indexOf(mon) + 2, Number(day)).getTime();
    const expected = Math.round((opensAt - new Date(2027, 2, 10).getTime()) / 86_400_000);
    expect(m.days?.value).toBe(String(expected));
  });

  it('asks only before the window, never in the open or closed phase', () => {
    expect(preEmergentCardModel({ ...base, now: at(2027, 0, 15) })!.reminder).toBe('ask');
    expect(preEmergentCardModel({ ...base, now: at(2027, 2, 5) })!.reminder).toBe('none');
    expect(preEmergentCardModel({ ...base, now: at(2027, 2, 30) })!.reminder).toBe('none');
  });

  it('mid-season track sits in proportion between Dec 1 and the close', () => {
    const m = preEmergentCardModel({ ...base, now: at(2027, 0, 15) })!;
    expect(m.track.today).toBeGreaterThan(0.35);
    expect(m.track.today).toBeLessThan(m.track.opens);
  });
});
