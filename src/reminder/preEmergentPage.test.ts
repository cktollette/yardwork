import { preEmergentWindow } from './window';

// Node built-ins under Jest (the app's tsconfig has no Node types).
declare const __dirname: string;
const { readFileSync } = require('fs') as { readFileSync(path: string, enc: 'utf8'): string };
const { join } = require('path') as { join(...parts: string[]): string };

/**
 * Drift test (item 29): `site/pre-emergent-north-texas.html` prints every
 * zone's window from this file's table, for 2027. A change to the table fails
 * here until the page matches (the page belongs to the site track; tell it).
 */

const PAGE = join(__dirname, '..', '..', 'site', 'pre-emergent-north-texas.html');
// Whitespace collapsed so a sentence that wraps in the HTML still matches.
const html = readFileSync(PAGE, 'utf8').replace(/\s+/g, ' ');
const YEAR = 2027;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (ms: number) => {
  const d = new Date(ms);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
};

/** A cell's text: tags dropped, `&nbsp;` as a space, whitespace collapsed. */
const text = (cell: string) =>
  cell
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The window table's body rows as [zone cell, opens, closes]. */
function pageRows(): [string, string, string][] {
  const table =
    /<table[^>]*aria-label="Pre-emergent window by hardiness zone"[^>]*>([\s\S]*?)<\/table>/.exec(
      html,
    );
  if (!table) throw new Error('window table not found on the page');
  const body = /<tbody[^>]*>([\s\S]*?)<\/tbody>/.exec(table[1]);
  if (!body) throw new Error('window table has no tbody');
  return [...body[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((row) => {
    const cells = [...row[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => text(c[1]));
    if (cells.length !== 3) throw new Error(`row without 3 cells: ${row[0]}`);
    return cells as [string, string, string];
  });
}

/** `8b` -> ['8b']; `3a and colder (1b and 2b match 3b)` -> 3a, 2a, 1a. */
function zonesOf(cell: string): string[] {
  const zone = /^(\d{1,2}[ab])/.exec(cell)?.[1];
  if (!zone) throw new Error(`no zone in cell: ${cell}`);
  if (zone === '3a' && /colder/.test(cell)) return ['3a', '2a', '1a'];
  return [zone];
}

describe('pre-emergent page matches the window table (item 29)', () => {
  const rows = pageRows();

  it('every row prints the app window for its zone', () => {
    for (const [cell, opens, closes] of rows) {
      for (const zone of zonesOf(cell)) {
        const w = preEmergentWindow(zone, YEAR);
        expect(w).not.toBeNull();
        expect({ zone, opens, closes }).toEqual({
          zone,
          opens: day(w!.opensAt),
          closes: day(w!.closesAt),
        });
      }
    }
  });

  it('covers every zone with a window, 3b to 10b, once each', () => {
    const listed = rows.map(([cell]) => zonesOf(cell)[0]).sort();
    const expected: string[] = [];
    for (let n = 10; n >= 3; n -= 1) expected.push(`${n}b`, `${n}a`);
    expect(listed).toEqual(expected.sort());
  });

  it('the 3a row says colder zones share it, and 1b and 2b match 3b, as the app does', () => {
    const row = rows.find(([cell]) => cell.startsWith('3a'));
    expect(row).toBeDefined();
    expect(zonesOf(row![0])).toEqual(['3a', '2a', '1a']);
    expect(row![0]).toMatch(/1b and 2b match 3b/);
    const b3 = preEmergentWindow('3b', YEAR);
    expect(preEmergentWindow('2b', YEAR)).toEqual(b3);
    expect(preEmergentWindow('1b', YEAR)).toEqual(b3);
  });

  it('the leap-year note names exactly the zones whose open date moves in a leap year', () => {
    const moved: string[] = [];
    for (let n = 3; n <= 10; n += 1) {
      for (const half of ['a', 'b']) {
        const zone = `${n}${half}`;
        const common = preEmergentWindow(zone, 2027)!;
        const leap = preEmergentWindow(zone, 2028)!;
        if (day(common.opensAt) !== day(leap.opensAt)) {
          moved.push(zone);
          expect(html).toContain(`Zone ${zone} opens ${day(leap.opensAt)} in leap years.`);
        }
        // The page has no note for close dates, so none may move.
        expect(day(leap.closesAt)).toBe(day(common.closesAt));
      }
    }
    const LEAP_NOTE = /Zone (\d{1,2}[ab]) opens [A-Z][a-z]{2} \d{1,2} in leap years\./g;
    const noted = [...html.matchAll(LEAP_NOTE)].map((m) => m[1]);
    expect(noted.sort()).toEqual(moved.sort());
  });

  it('says zones 11 and warmer have none, as the app does', () => {
    expect(preEmergentWindow('11a', YEAR)).toBeNull();
    expect(html).toContain('Zones 11 and warmer have no spring window.');
  });
});
