import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Button from '../components/Button';
import StatRow from '../components/StatRow';
import type { Mow, Property, Zone } from '../mow/models';
import ProgressGate from './ProgressGate';
import StatsScreen from './StatsScreen';

// Run the focus effect once, like a mount effect. (Stats' loader builds a fresh
// object in .then(), so a run-every-render `(cb) => cb()` mock would loop.)
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => void | (() => void)) => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const React = require('react');
    React.useEffect(cb, []);
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../share/ShareCardModal', () => {
  const { Text: MockText } = require('react-native');
  return {
    __esModule: true,
    default: ({ model }: { model: { sheetTitle: string; heroValue: string } }) => (
      <MockText>{`SHARE_MODAL ${model.sheetTitle} ${model.heroValue}`}</MockText>
    ),
  };
});
jest.mock('../mow/asyncStorageRepositories', () => ({
  mowRepository: { listMows: jest.fn() },
  propertyRepository: { getOrCreateDefault: jest.fn() },
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { mowRepository, propertyRepository } = require('../mow/asyncStorageRepositories');

const DAY = 86_400_000;
// Friday 2026-12-04, noon UTC.
const NOW = Date.parse('2026-12-04T12:00:00Z');
const navigation = { navigate: jest.fn(), popTo: jest.fn() };
const PROPERTY: Property = { id: 'p1', name: 'My Lawn', createdAt: 0, zones: [] };
const ZONE: Zone = { id: 'z1', name: 'Lawn', vertices: [], areaSqFt: 6200 };
const WITH_LAWN: Property = { ...PROPERTY, zones: [ZONE] };

let nextId = 0;
function mow(over: Partial<Mow> = {}): Mow {
  nextId += 1;
  return {
    id: `m${nextId}`,
    propertyId: 'p1',
    startedAt: NOW,
    endedAt: NOW + 1_800_000,
    durationSeconds: 1800,
    ...over,
  };
}
/** One 30 minute mow a week, newest first, for `weeks` weeks ending this week. */
const weekly = (weeks: number, over: Partial<Mow> = {}) =>
  Array.from({ length: weeks }, (_, i) => mow({ startedAt: NOW - i * 7 * DAY, ...over }));

async function renderStats(mows: Mow[], property: Property = PROPERTY): Promise<ReactTestRenderer> {
  mowRepository.listMows.mockResolvedValue(mows);
  propertyRepository.getOrCreateDefault.mockResolvedValue(property);
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<StatsScreen navigation={navigation as never} route={{} as never} />);
  });
  await act(async () => {});
  return tree;
}
const json = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());
/** Every stat cell on the screen as "value label". */
const cells = (tree: ReactTestRenderer) =>
  tree.root
    .findAllByType(StatRow)
    .flatMap((row) => row.props.cells.map((c: { value: unknown; label: string }) => `${c.value} ${c.label}`));
const gates = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(ProgressGate).map((g) => ({ label: g.props.label, hint: g.props.hint, done: g.props.done }));
const pressText = (tree: ReactTestRenderer, text: string) => {
  let node = tree.root.findAll(
    (n) => (n.type as unknown) === 'Text' && n.props.children === text,
  )[0].parent;
  while (node && typeof node.props.onPress !== 'function') node = node.parent;
  act(() => node!.props.onPress());
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, 'now').mockImplementation(() => NOW);
});
afterEach(() => jest.restoreAllMocks());

describe('StatsScreen - chart card', () => {
  it('heads the chart with the streak, the longest streak, and this week', async () => {
    const tree = await renderStats(weekly(4));
    const shown = json(tree);
    expect(shown).toContain('LAST 12 WEEKS');
    expect(shown).toContain('4 week streak');
    expect(shown).toContain('Longest 4 weeks');
    expect(shown).toContain('30 min');
    expect(shown).toContain('this week');
  });

  it('says week, not weeks, for a longest streak of one', async () => {
    const shown = json(await renderStats([mow()]));
    expect(shown).toContain('1 week streak');
    expect(shown).toContain('Longest 1 week');
    expect(shown).not.toContain('Longest 1 weeks');
  });

  it('draws the chart from the same log: four bars, eight stubs', async () => {
    const tree = await renderStats(weekly(4));
    const hosts = (testID: string) =>
      tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === testID).length;
    expect(hosts('week-bar-current')).toBe(1);
    expect(hosts('week-bar')).toBe(3);
    expect(hosts('week-stub')).toBe(8);
  });

  it('with no sessions it still renders: zero streak, zero minutes, twelve stubs', async () => {
    const tree = await renderStats([]);
    const shown = json(tree);
    expect(shown).toContain('0 week streak');
    // The sub line is omitted, not `Longest 0 weeks`.
    expect(shown).not.toContain('Longest');
    expect(shown).toContain('0 min');
    expect(
      tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'week-stub'),
    ).toHaveLength(12);
  });
});

describe('StatsScreen - lifetime', () => {
  it('shows mows and hours, then area and pace once a lawn is drawn', async () => {
    const tree = await renderStats(weekly(4), WITH_LAWN);
    // 4 mows x 6,200 sq ft = 24,800; 120 minutes -> 207 sq ft/min.
    expect(cells(tree)).toEqual(
      expect.arrayContaining(['4 mows', '2.0 hours', '25k sq ft mowed', '207 sq ft/min']),
    );
    expect(json(tree)).not.toContain('Draw your lawn');
  });

  it('says mow, not mows, for one', async () => {
    expect(cells(await renderStats([mow()]))).toEqual(
      expect.arrayContaining(['1 mow', '0.5 hours']),
    );
  });

  it('without a lawn the area row is a hint and a secondary Draw your lawn button', async () => {
    const tree = await renderStats(weekly(4));
    expect(json(tree)).toContain('Draw your lawn to unlock area and efficiency.');
    expect(cells(tree).some((c) => c.includes('sq ft'))).toBe(false);
    const button = tree.root.findAllByType(Button).find((b) => b.props.label === 'Draw your lawn')!;
    expect(button.props.variant).toBe('secondary');
    act(() => button.props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('LawnDraw', { propertyId: 'p1', mode: 'create' });
  });

  it('with a lawn and no mows it shows the area and leaves pace out (never a null)', async () => {
    const tree = await renderStats([], WITH_LAWN);
    expect(cells(tree)).toEqual(expect.arrayContaining(['0 mows', '0 sq ft mowed']));
    expect(cells(tree).some((c) => c.includes('sq ft/min'))).toBe(false);
    expect(cells(tree).some((c) => /null|undefined|NaN/.test(c))).toBe(false);
  });

  it('a leaf cleanup adds hours but is not a mow', async () => {
    const tree = await renderStats([mow(), mow({ job: 'leaf_cleanup', durationSeconds: 3600 })]);
    expect(cells(tree)).toEqual(expect.arrayContaining(['1 mow', '1.5 hours']));
  });
});

describe('StatsScreen - habits', () => {
  it('below three mows the whole card is one gate with a 3 segment bar', async () => {
    const tree = await renderStats([mow()]);
    expect(gates(tree)).toEqual([
      {
        done: 1,
        label: '1 of 3 mows',
        hint: 'Log 2 more mows to unlock averages.',
      },
    ]);
    expect(cells(tree).some((c) => c.includes('days between mows'))).toBe(false);
  });

  it('says 1 more mow at two mows', async () => {
    const tree = await renderStats(weekly(2));
    expect(gates(tree)[0]).toMatchObject({
      label: '2 of 3 mows',
      hint: 'Log 1 more mow to unlock averages.',
    });
  });

  it('with everything unlocked it shows all four habits and no gate', async () => {
    const tree = await renderStats(weekly(4, { hocInches: 0.75, toolTypes: ['mower'] }));
    expect(cells(tree)).toEqual(
      expect.arrayContaining([
        '7.0 days between mows',
        '0.9 mows / week (30d)',
        '0.75" average HOC',
        'Mower most used - 4 mows',
      ]),
    );
    expect(gates(tree)).toEqual([]);
  });

  it('average HOC keeps its own gate: three mows, one with a height of cut', async () => {
    const mows = [
      mow({ startedAt: NOW, hocInches: 1, toolTypes: ['mower'] }),
      mow({ startedAt: NOW - 7 * DAY, toolTypes: ['mower'] }),
      mow({ startedAt: NOW - 14 * DAY, toolTypes: ['mower'] }),
    ];
    const tree = await renderStats(mows);
    expect(cells(tree)).toEqual(expect.arrayContaining(['Mower most used - 3 mows']));
    expect(cells(tree).some((c) => c.includes('average HOC'))).toBe(false);
    expect(gates(tree)).toEqual([
      {
        done: 1,
        label: '1 of 3 mows with a height of cut',
        hint: 'Log 3 mows with a height of cut to unlock average HOC.',
      },
    ]);
  });

  it('most-used tool keeps its own gate, and both can be locked at once', async () => {
    const tree = await renderStats(weekly(3));
    expect(cells(tree)).toEqual(expect.arrayContaining(['7.0 days between mows']));
    expect(gates(tree)).toEqual([
      {
        done: 0,
        label: '0 of 3 mows with a height of cut',
        hint: 'Log 3 mows with a height of cut to unlock average HOC.',
      },
      {
        done: 0,
        label: '0 of 3 mows with a tool',
        hint: 'Log 3 mows with a tool to unlock your most-used tool.',
      },
    ]);
  });
});

describe('StatsScreen - lawn row', () => {
  it('shows the lawn area and Manage zones pops to the existing Tabs route on the Lawn tab', async () => {
    const tree = await renderStats([mow()], WITH_LAWN);
    expect(json(tree)).toContain('LAWN AREA');
    expect(json(tree)).toContain('6,200 sq ft');
    pressText(tree, 'Manage zones');
    expect(navigation.popTo).toHaveBeenCalledWith('Tabs', { screen: 'Lawn' });
    expect(navigation.navigate).not.toHaveBeenCalledWith('Tabs', expect.anything());
  });

  it('has no lawn row until a lawn is drawn', async () => {
    const shown = json(await renderStats([mow()]));
    expect(shown).not.toContain('LAWN AREA');
    expect(shown).not.toContain('Manage zones');
  });
});

describe('StatsScreen - states', () => {
  it('all copy is ASCII', async () => {
    const tree = await renderStats(weekly(4, { hocInches: 0.75, toolTypes: ['mower'] }), WITH_LAWN);
    // eslint-disable-next-line no-control-regex
    expect(json(tree)).toMatch(/^[\x00-\x7F]*$/);
    // eslint-disable-next-line no-control-regex
    expect(json(await renderStats([mow()]))).toMatch(/^[\x00-\x7F]*$/);
  });

  it('pads the bottom by the home-indicator inset', async () => {
    const tree = await renderStats([mow()]);
    const scroll = tree.root.findAll(
      (n) => typeof n.type === 'string' && n.props.contentContainerStyle !== undefined,
    )[0];
    const flat = Object.assign({}, ...[scroll.props.contentContainerStyle].flat(3));
    expect(flat.paddingBottom).toBe(32 + 34);
  });

  it('renders the error state (not an eternal blank) when a read rejects', async () => {
    mowRepository.listMows.mockRejectedValue(new Error('read failed'));
    propertyRepository.getOrCreateDefault.mockResolvedValue(PROPERTY);
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(<StatsScreen navigation={navigation as never} route={{} as never} />);
    });
    await act(async () => {});
    expect(json(tree)).toContain("Couldn't load");
    expect(json(tree)).toContain('Retry');
  });
});

describe('StatsScreen - season recap card (D-103)', () => {
  const primaries = (tree: ReactTestRenderer) =>
    tree.root.findAllByType(Button).filter((b) => b.props.variant === 'primary');

  it('in December, the season card goes first with the only filled button', async () => {
    const tree = await renderStats(weekly(3), WITH_LAWN);
    const out = json(tree);
    expect(out).toContain('2026 SEASON');
    expect(out).toContain('3 mows - 1.5 hours');
    expect(out.indexOf('2026 SEASON')).toBeLessThan(out.indexOf('LAST 12 WEEKS'));
    expect(primaries(tree).map((b) => b.props.label)).toEqual(['Share your season']);
    act(() => primaries(tree)[0].props.onPress());
    expect(json(tree)).toContain('SHARE_MODAL Share your season 3');
  });

  it('under an hour the line reads minutes', async () => {
    expect(json(await renderStats([mow()]))).toContain('1 mow - 30 minutes');
  });

  it('no card in season, or with leaf cleanups only', async () => {
    const JULY = Date.parse('2026-07-15T12:00:00Z');
    jest.spyOn(Date, 'now').mockImplementation(() => JULY);
    expect(json(await renderStats([mow({ startedAt: JULY })]))).not.toContain('SEASON');
    jest.spyOn(Date, 'now').mockImplementation(() => NOW);
    expect(json(await renderStats([mow({ job: 'leaf_cleanup' })]))).not.toContain('SEASON');
  });

  it('no card when the log fails to load', async () => {
    mowRepository.listMows.mockRejectedValue(new Error('read failed'));
    propertyRepository.getOrCreateDefault.mockResolvedValue(PROPERTY);
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(<StatsScreen navigation={navigation as never} route={{} as never} />);
    });
    await act(async () => {});
    expect(json(tree)).not.toContain('SEASON');
  });
});


describe('StatsScreen - Yard Report row (D-120)', () => {
  it('last month has 2 mows: the row goes first, above the season card, and opens the report', async () => {
    // NOW is Dec 4; Nov 20 and Nov 27 are November mows.
    const tree = await renderStats(weekly(3), WITH_LAWN);
    const out = json(tree);
    expect(out).toContain('November report');
    expect(out).toContain('2 mows - 7 days apart');
    expect(out.indexOf('November report')).toBeLessThan(out.indexOf('2026 SEASON'));
    pressText(tree, 'November report');
    expect(navigation.navigate).toHaveBeenCalledWith('YardReport');
  });

  it('shows all month, after the 10th too; not with one mow last month', async () => {
    jest.spyOn(Date, 'now').mockImplementation(() => Date.parse('2026-12-28T12:00:00Z'));
    const nov = [mow({ startedAt: Date.parse('2026-11-05T15:00:00Z') }), mow({ startedAt: Date.parse('2026-11-12T15:00:00Z') })];
    expect(json(await renderStats(nov))).toContain('November report');
    expect(json(await renderStats([nov[0]]))).not.toContain('November report');
  });
});
