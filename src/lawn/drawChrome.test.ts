import { drawChrome, pointsLabel, type DrawState } from './drawChrome';

const state = (over: Partial<DrawState>): DrawState => ({
  vertexCount: 0,
  closed: false,
  editing: true,
  saving: false,
  areaSqFt: 6200,
  ...over,
});
const view = (s: Partial<DrawState>) => {
  const c = drawChrome(state(s));
  return {
    status: [c.statusLead, c.statusDetail],
    slots: c.slots.map((x) => `${x.label}:${x.style}${x.disabled ? ':disabled' : ''}`),
    dimmed: c.dimmed,
  };
};

describe('drawChrome: the spec state table', () => {
  it('Framing: create, 0 points, Draw off', () => {
    expect(view({ editing: false })).toEqual({
      status: ['Pan to frame your lawn', null],
      slots: ['Draw:plain', 'Undo:plain:disabled', 'Done:plain:disabled'],
      dimmed: false,
    });
  });

  it('Ready to draw: 0 points, Draw on', () => {
    expect(view({})).toEqual({
      status: ['Tap to place points', null],
      slots: ['Draw:on', 'Undo:plain:disabled', 'Done:plain:disabled'],
      dimmed: false,
    });
  });

  it('Drawing: Done disabled under 3 points, primary from 3', () => {
    expect(view({ vertexCount: 1 }).status).toEqual(['1 point', 'Tap to place']);
    expect(view({ vertexCount: 2 }).slots).toEqual(['Draw:on', 'Undo:plain', 'Done:plain:disabled']);
    expect(view({ vertexCount: 3 })).toEqual({
      status: ['3 points', 'Tap to place'],
      slots: ['Draw:on', 'Undo:plain', 'Done:primary'],
      dimmed: false,
    });
  });

  it('Drawing, paused: Draw off with points', () => {
    expect(view({ vertexCount: 3, editing: false })).toEqual({
      status: ['3 points', 'Pan to frame'],
      slots: ['Draw:plain', 'Undo:plain', 'Done:primary'],
      dimmed: false,
    });
  });

  it('Closed, and Closed while editing', () => {
    expect(view({ vertexCount: 6, closed: true, editing: false })).toEqual({
      status: ['6,200 sq ft', '6 points'],
      slots: ['Edit points:plain', 'Redraw:plain', 'Save lawn:primary'],
      dimmed: false,
    });
    expect(view({ vertexCount: 6, closed: true, editing: true })).toEqual({
      status: ['6,200 sq ft', 'Drag a point'],
      slots: ['Edit points:on', 'Redraw:plain', 'Save lawn:primary'],
      dimmed: false,
    });
  });

  it('Saving: status as Closed, every slot disabled, bar dimmed', () => {
    expect(view({ vertexCount: 6, closed: true, editing: false, saving: true })).toEqual({
      status: ['6,200 sq ft', '6 points'],
      slots: ['Edit points:plain:disabled', 'Redraw:plain:disabled', 'Saving...:primary:disabled'],
      dimmed: true,
    });
  });

  it('toggles are switches with a checked state and never change their label', () => {
    const open = drawChrome(state({ editing: true })).slots[0];
    expect(open).toMatchObject({ label: 'Draw', toggle: true, checked: true });
    const closed = drawChrome(state({ closed: true, vertexCount: 4, editing: false })).slots[0];
    expect(closed).toMatchObject({ label: 'Edit points', toggle: true, checked: false });
    expect(drawChrome(state({})).slots[1].toggle).toBe(false);
  });

  it('at most one primary slot, and copy is ASCII', () => {
    for (const s of [
      {},
      { vertexCount: 5 },
      { vertexCount: 5, closed: true },
      { vertexCount: 5, closed: true, saving: true },
    ]) {
      const c = drawChrome(state(s));
      expect(c.slots.filter((x) => x.style === 'primary').length).toBeLessThanOrEqual(1);
      expect(/[^\x00-\x7F]/.test(JSON.stringify(c))).toBe(false);
    }
  });

  it('pointsLabel is singular for one', () => {
    expect(pointsLabel(1)).toBe('1 point');
    expect(pointsLabel(0)).toBe('0 points');
  });
});
