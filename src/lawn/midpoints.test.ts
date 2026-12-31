import { edgeMidpoints, insertMidpoint } from './midpoints';
import type { Position } from '../mow/models';

const SQUARE: Position[] = [
  [0, 0],
  [2, 0],
  [2, 2],
  [0, 2],
];

describe('edgeMidpoints', () => {
  it('gives one middle per edge, the closing edge last', () => {
    expect(edgeMidpoints(SQUARE)).toEqual([
      [1, 0],
      [2, 1],
      [1, 2],
      [0, 1],
    ]);
  });

  it('gives none for a ring that is not a polygon yet', () => {
    expect(edgeMidpoints([])).toEqual([]);
    expect(edgeMidpoints(SQUARE.slice(0, 2))).toEqual([]);
  });
});

describe('insertMidpoint', () => {
  it('adds the middle right after the edge start', () => {
    expect(insertMidpoint(SQUARE, 0)).toEqual([[0, 0], [1, 0], [2, 0], [2, 2], [0, 2]]);
    expect(insertMidpoint(SQUARE, 2)).toEqual([[0, 0], [2, 0], [2, 2], [1, 2], [0, 2]]);
  });

  it('appends for the closing edge', () => {
    expect(insertMidpoint(SQUARE, 3)).toEqual([...SQUARE, [0, 1]]);
  });

  it('leaves the ring alone for an edge that does not exist', () => {
    for (const edge of [-1, 4, 1.5, NaN]) {
      expect(insertMidpoint(SQUARE, edge)).toBe(SQUARE);
    }
    const open = SQUARE.slice(0, 2);
    expect(insertMidpoint(open, 0)).toBe(open);
  });

  it('never changes the input', () => {
    const copy = SQUARE.map((p) => [...p]);
    insertMidpoint(SQUARE, 1);
    expect(SQUARE).toEqual(copy);
  });
});
