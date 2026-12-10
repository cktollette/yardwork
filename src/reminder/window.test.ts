import {
  openRowEndsAt,
  parseZone,
  preEmergentWindow,
  reminderFireAt,
  zoneHasWindow,
} from './window';

// Local-time constructors throughout: the table is local.
const local = (y: number, m: number, d: number, h = 0) => new Date(y, m - 1, d, h).getTime();
const pre = (id: string, startedAt: number) => ({ id, startedAt, job: 'pre_emergent' as const });

describe('the window table', () => {
  it.each([
    ['1a', [5, 15], [6, 5]],
    ['3a', [5, 15], [6, 5]],
    ['4a', [5, 1], [5, 25]],
    ['5a', [4, 15], [5, 10]],
    ['6a', [4, 1], [4, 25]],
    ['7a', [3, 15], [4, 10]],
    ['8a', [3, 1], [3, 25]],
    ['9a', [2, 15], [3, 10]],
    ['10a', [2, 1], [2, 25]],
  ])('zone %s opens and closes on the table dates', (zone, [om, od], [cm, cd]) => {
    expect(preEmergentWindow(zone, 2027)).toEqual({
      opensAt: local(2027, om, od),
      closesAt: local(2027, cm, cd),
    });
  });

  it('the b half opens and closes 7 days earlier, across a month edge', () => {
    expect(preEmergentWindow('8b', 2027)).toEqual({
      opensAt: local(2027, 2, 22),
      closesAt: local(2027, 3, 18),
    });
    expect(preEmergentWindow('4b', 2027)?.opensAt).toBe(local(2027, 4, 24));
  });

  it('11 and warmer, and anything not a zone, has no window', () => {
    for (const z of ['11a', '11b', '13b', '14a', '0a', '8', '8c', '', undefined, 8]) {
      expect(preEmergentWindow(z, 2027)).toBeNull();
    }
    expect(zoneHasWindow('10b')).toBe(true);
    expect(zoneHasWindow('12a')).toBe(false);
    expect(parseZone('13b')).toEqual({ zone: 13, half: 'b' });
  });

  it('the open row runs through the close date plus 14 days', () => {
    const w = preEmergentWindow('8a', 2027)!;
    expect(openRowEndsAt(w)).toBe(local(2027, 4, 9)); // Mar 25 + 14 = Apr 8, inclusive
  });
});

describe('when the reminder fires', () => {
  it("9:00 AM local on this year's open date", () => {
    expect(reminderFireAt('8a', [], local(2027, 1, 15, 12))).toBe(local(2027, 3, 1, 9));
  });

  it('a date already past this year goes to next year', () => {
    expect(reminderFireAt('8a', [], local(2027, 3, 1, 10))).toBe(local(2028, 3, 1, 9));
    expect(reminderFireAt('8a', [], local(2026, 12, 10, 12))).toBe(local(2027, 3, 1, 9));
  });

  it('a pre-emergent already down this year moves it to next year', () => {
    const now = local(2027, 2, 10, 12);
    expect(reminderFireAt('8a', [pre('p', local(2027, 2, 5))], now)).toBe(local(2028, 3, 1, 9));
    // Last year's does not count.
    expect(reminderFireAt('8a', [pre('p', local(2026, 9, 5))], now)).toBe(local(2027, 3, 1, 9));
  });

  it('no zone, or no window, means no reminder', () => {
    expect(reminderFireAt(undefined, [], local(2027, 1, 15))).toBeNull();
    expect(reminderFireAt('11a', [], local(2027, 1, 15))).toBeNull();
  });
});
