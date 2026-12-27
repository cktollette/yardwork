import { lawnSummary, reminderLine, resultCardOrder, windowSummary } from './result';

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
