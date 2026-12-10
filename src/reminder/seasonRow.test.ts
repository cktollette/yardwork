import { chooseSeasonRow, type SeasonRowInput } from './seasonRow';

const local = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
const base: SeasonRowInput = {
  now: local(2027, 1, 15),
  zone: '8a',
  hasOpener: false,
  permission: 'undetermined',
  askedYear: null,
  hasRecap: false,
  mowInProgress: false,
};
const kind = (over: Partial<SeasonRowInput>) => chooseSeasonRow({ ...base, ...over })?.kind ?? null;

describe('the season row, top-down', () => {
  it('a mow in progress shows nothing', () => {
    expect(kind({ mowInProgress: true, hasRecap: true })).toBeNull();
  });

  it('Jan 1 to the open date, not asked: the ask row', () => {
    expect(chooseSeasonRow({ ...base, now: local(2027, 1, 1, 0) })).toEqual({
      kind: 'ask',
      title: 'Pre-emergent reminder',
      subtitle: "Get a heads-up when Zone 8a's window opens",
    });
    expect(kind({ now: local(2027, 2, 28, 23) })).toBe('ask');
  });

  it('granted: the set row with the open date and zone', () => {
    expect(chooseSeasonRow({ ...base, permission: 'granted' })).toEqual({
      kind: 'set',
      title: 'Pre-emergent reminder set',
      subtitle: 'Mar 1 - Zone 8a',
    });
    expect(chooseSeasonRow({ ...base, zone: '8b', permission: 'granted' })).toMatchObject({
      subtitle: 'Feb 22 - Zone 8b',
    });
  });

  it('answered this year, or denied: no reminder row, the recap if there is one', () => {
    expect(kind({ askedYear: 2027 })).toBeNull();
    expect(kind({ permission: 'denied', hasRecap: true })).toBe('recap');
    // Last year's answer does not count.
    expect(kind({ askedYear: 2026 })).toBe('ask');
  });

  it('no zone saved: the set-your-zone row in January and February only', () => {
    expect(chooseSeasonRow({ ...base, zone: undefined })).toEqual({
      kind: 'noZone',
      title: 'Pre-emergent reminder',
      subtitle: 'Set your hardiness zone to get one',
    });
    expect(kind({ zone: undefined, now: local(2027, 3, 1, 0) })).toBeNull();
    expect(kind({ zone: undefined, permission: 'denied' })).toBeNull();
  });

  it('open date to close date + 14 days, no opener: the window row', () => {
    expect(chooseSeasonRow({ ...base, now: local(2027, 3, 1, 0) })).toEqual({
      kind: 'open',
      title: 'Pre-emergent window is open',
      subtitle: 'Zone 8a - Mar 1 to Mar 25',
    });
    expect(kind({ now: local(2027, 4, 8, 23) })).toBe('open');
    expect(kind({ now: local(2027, 4, 9, 0) })).toBeNull();
    // Permission does not matter once the window is open.
    expect(kind({ now: local(2027, 3, 10), permission: 'denied' })).toBe('open');
  });

  it('a season opener this year hides the reminder and window rows', () => {
    expect(kind({ hasOpener: true })).toBeNull();
    expect(kind({ hasOpener: true, now: local(2027, 3, 10) })).toBeNull();
    expect(kind({ hasOpener: true, hasRecap: true })).toBe('recap');
  });

  it('11 and warmer never offers a reminder', () => {
    expect(kind({ zone: '11a' })).toBeNull();
    expect(kind({ zone: '11a', now: local(2027, 2, 10), hasRecap: true })).toBe('recap');
  });

  it('December: the recap', () => {
    expect(kind({ now: local(2026, 12, 10), hasRecap: true })).toBe('recap');
    expect(kind({ now: local(2026, 12, 10) })).toBeNull();
  });
});

describe('the season row at the exact edges', () => {
  const ms = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime();
  it('the ask row ends the instant the window opens', () => {
    expect(kind({ now: ms(2027, 3, 1) - 1 })).toBe('ask');
    expect(kind({ now: ms(2027, 3, 1) })).toBe('open');
  });
  it('a b-half zone switches 7 days earlier', () => {
    expect(kind({ zone: '8b', now: ms(2027, 2, 22) - 1 })).toBe('ask');
    expect(kind({ zone: '8b', now: ms(2027, 2, 22) })).toBe('open');
  });
  it('the window row ends after the last ms of close + 14 days', () => {
    expect(kind({ now: ms(2027, 4, 9) - 1 })).toBe('open');
    expect(kind({ now: ms(2027, 4, 9) })).toBeNull();
  });
  it('the no-zone row ends at Mar 1 00:00', () => {
    expect(kind({ zone: undefined, now: ms(2027, 3, 1) - 1 })).toBe('noZone');
    expect(kind({ zone: undefined, now: ms(2027, 3, 1) })).toBeNull();
  });
});
