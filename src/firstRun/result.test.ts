import {
  lawnSummary,
  reminderLine,
  resultCardOrder,
  resultHeader,
  windowSummary,
} from './result';

const zone = (areaSqFt: number, grassType?: string) => ({
  id: String(areaSqFt),
  name: 'Lawn',
  vertices: [],
  areaSqFt,
  ...(grassType ? { grassType } : {}),
});
const at = (y: number, m: number, d: number) => new Date(y, m, d, 12).getTime();

describe('first-run result (D-129)', () => {
  it('orders the window card first only for the weeds goal', () => {
    expect(resultCardOrder('weeds')).toEqual(['window', 'lawn']);
    expect(resultCardOrder('numbers')).toEqual(['lawn', 'window']);
    expect(resultCardOrder(null)).toEqual(['lawn', 'window']);
  });

  it('sums the lawn with a zone count and the grass type', () => {
    expect(lawnSummary([])).toEqual({ kind: 'none' });
    expect(lawnSummary([zone(4000, 'Bermuda'), zone(2200)])).toEqual({
      kind: 'traced',
      total: '6,200',
      detail: '2 zones - Bermuda',
    });
    expect(lawnSummary([zone(900)])).toMatchObject({ detail: '1 zone' });
  });

  it("shows this year's window until it closes, then next year's", () => {
    const jan = windowSummary('8a', at(2027, 0, 27));
    expect(jan.kind).toBe('window');
    if (jan.kind !== 'window') return;
    expect(new Date(jan.opensAt).getFullYear()).toBe(2027);
    expect(jan.detail).toBe(
      'Zone 8a - put it down before soil reaches 55F and crabgrass sprouts.',
    );
    expect(jan.title).toMatch(/^[A-Z][a-z]{2} \d{1,2} to [A-Z][a-z]{2} \d{1,2}$/);
    const late = windowSummary('8a', at(2027, 10, 1));
    expect(late.kind === 'window' && new Date(late.opensAt).getFullYear()).toBe(2028);
  });

  it('zone 11 and up has no window; no zone asks for one', () => {
    expect(windowSummary('11a', at(2027, 0, 1))).toEqual({
      kind: 'noWindow',
      title: 'No pre-emergent window in Zone 11a',
    });
    expect(windowSummary(undefined, at(2027, 0, 1))).toEqual({ kind: 'noZone' });
  });

  it('the reminder line follows the permission and the asked year', () => {
    const now = at(2027, 0, 27);
    expect(reminderLine('undetermined', null, now)).toBe('ask');
    expect(reminderLine('undetermined', 2027, now)).toBe('none');
    expect(reminderLine('undetermined', 2026, now)).toBe('ask');
    expect(reminderLine('granted', null, now)).toBe('set');
    expect(reminderLine('denied', null, now)).toBe('none');
    expect(reminderLine(null, null, now)).toBe('none');
  });
});

describe('result header answers the goal (item 28)', () => {
  const traced = lawnSummary([zone(4000), zone(2200)]);
  const none = lawnSummary([]);
  const JAN = at(2027, 0, 27);

  it('weeds with a zone: the date the window opens, or that it is open', () => {
    const win = windowSummary('8a', JAN);
    if (win.kind !== 'window') throw new Error('expected a window');
    expect(resultHeader('weeds', none, win, JAN)).toEqual({
      title: 'Your pre-emergent window opens Mar 1',
      logFirst: false,
    });
    // The opening day itself reads open.
    expect(resultHeader('weeds', none, win, win.opensAt).title).toBe(
      'Your pre-emergent window is open',
    );
    expect(resultHeader('weeds', none, win, win.opensAt - 1).title).toBe(
      'Your pre-emergent window opens Mar 1',
    );
  });

  it("weeds after this year's window closed: next year's opening date", () => {
    const JUNE = at(2027, 5, 1);
    const win = windowSummary('8a', JUNE);
    if (win.kind !== 'window') throw new Error('expected a window');
    expect(new Date(win.opensAt).getFullYear()).toBe(2028);
    expect(resultHeader('weeds', none, win, JUNE).title).toBe(
      'Your pre-emergent window opens Mar 1',
    );
  });

  it('weeds with no zone or no window: the plain header', () => {
    expect(resultHeader('weeds', none, windowSummary(undefined, JAN), JAN).title).toBe(
      "You're set up",
    );
    expect(resultHeader('weeds', traced, windowSummary('11a', JAN), JAN).title).toBe(
      'Your lawn is set up',
    );
  });

  it('numbers with a lawn: the size; without one, the plain header', () => {
    expect(resultHeader('numbers', traced, windowSummary(undefined, JAN), JAN)).toEqual({
      title: '6,200 sq ft, ready to track',
      logFirst: false,
    });
    expect(resultHeader('numbers', none, windowSummary(undefined, JAN), JAN).title).toBe(
      "You're set up",
    );
  });

  it('schedule and healthy: log the last mow, and that button leads', () => {
    for (const goal of ['schedule', 'healthy'] as const) {
      expect(resultHeader(goal, none, windowSummary(undefined, JAN), JAN)).toEqual({
        title: 'Log your last mow to start the clock',
        logFirst: true,
      });
    }
  });

  it('no goal: the plain header, Go to Klippa leads', () => {
    expect(resultHeader(null, traced, windowSummary('8a', JAN), JAN)).toEqual({
      title: 'Your lawn is set up',
      logFirst: false,
    });
  });

  it('never claims a mowing height', () => {
    for (const goal of ['schedule', 'weeds', 'numbers', 'healthy', null] as const) {
      expect(resultHeader(goal, traced, windowSummary('8a', JAN), JAN).title).not.toMatch(
        /height|inch|"/i,
      );
    }
  });
});
