import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { addDays } from '../growth/growth';
import type { Mow, Property } from '../mow/models';
import YardReportScreen, { yardReportTitle } from './YardReportScreen';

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
jest.mock('../mow/asyncStorageRepositories', () => ({
  mowRepository: { listMows: jest.fn() },
  propertyRepository: { getOrCreateDefault: jest.fn() },
}));
let mockWeather: unknown = { phase: 'loading' };
const mockRetry = jest.fn();
const mockGrowthCalls: unknown[][] = [];
jest.mock('../growth/useGrassGrowth', () => ({
  useGrassGrowth: (...args: unknown[]) => {
    mockGrowthCalls.push(args);
    return { weather: mockWeather, retry: mockRetry };
  },
}));
jest.mock('../reminder/ExpoReminderService', () => ({
  expoReminderService: {
    getPermission: jest.fn(),
    requestPermission: jest.fn(),
    schedule: jest.fn(),
    cancel: jest.fn(),
    scheduleReport: jest.fn(),
    cancelReport: jest.fn(),
    onTap: jest.fn(),
  },
}));
jest.mock('../reminder/askedStore', () => ({ readAskedYear: jest.fn(), writeAskedYear: jest.fn() }));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { mowRepository, propertyRepository } = require('../mow/asyncStorageRepositories');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { expoReminderService: reminder } = require('../reminder/ExpoReminderService');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const asked = require('../reminder/askedStore');

// Thursday Dec 3, 2026, local: the report is November's.
const NOW = new Date(2026, 11, 3, 12).getTime();
const at = (month: number, day: number) => new Date(2026, month, day, 9).getTime();
const navigation = { navigate: jest.fn(), setOptions: jest.fn() };
const FESCUE: Property = {
  id: 'p1',
  name: 'My Lawn',
  createdAt: 0,
  zones: [{ id: 'z', name: 'Front', vertices: [], areaSqFt: 6000, grassType: 'Fescue' }],
};
const UNCLASSED: Property = { ...FESCUE, zones: [{ id: 'z', name: 'Front', vertices: [], areaSqFt: 6000 }] };

let seq = 0;
function mow(month: number, day: number, extra: Partial<Mow> = {}): Mow {
  seq += 1;
  const startedAt = at(month, day);
  return { id: `m${seq}`, propertyId: 'p1', startedAt, endedAt: startedAt + 3600_000, durationSeconds: 3600, ...extra };
}
// October every 7 days (a usual of 7), then November with an 11 day gap and a scalp.
const LOG = [
  mow(9, 3),
  mow(9, 10),
  mow(9, 17),
  mow(9, 24),
  mow(9, 31, { hocInches: 3.5 }),
  mow(10, 3, { hocInches: 3.5 }),
  mow(10, 14, { hocInches: 2 }),
];
function fullDays() {
  const out = [];
  for (let d = '2026-08-01'; d <= '2026-12-18'; d = addDays(d, 1)) out.push({ date: d, highF: 78, lowF: 58 });
  return out;
}
const READY = { phase: 'ready', cache: { fetchedAt: NOW, days: fullDays() }, failed: false };

async function render(log: Mow[] = LOG, property: Property = FESCUE): Promise<ReactTestRenderer> {
  mowRepository.listMows.mockResolvedValue(log);
  propertyRepository.getOrCreateDefault.mockResolvedValue(property);
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<YardReportScreen navigation={navigation as never} route={{} as never} />);
  });
  await act(async () => {});
  return tree;
}
const json = (t: ReactTestRenderer) => JSON.stringify(t.toJSON());
function press(t: ReactTestRenderer, label: string) {
  let node = t.root.findAll((n) => (n.type as unknown) === 'Text' && n.props.children === label)[0].parent;
  while (node && typeof node.props.onPress !== 'function') node = node.parent;
  return act(async () => {
    node!.props.onPress();
  });
}

beforeEach(() => {
  mockWeather = READY;
  mockGrowthCalls.length = 0;
  jest.spyOn(Date, 'now').mockImplementation(() => NOW);
  reminder.getPermission.mockResolvedValue('granted');
  reminder.requestPermission.mockResolvedValue('granted');
  reminder.scheduleReport.mockResolvedValue(undefined);
  reminder.cancelReport.mockResolvedValue(undefined);
  asked.readAskedYear.mockResolvedValue(null);
  asked.writeAskedYear.mockResolvedValue(undefined);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

describe('YardReportScreen', () => {
  it('titles the header with the report month', () => {
    expect(yardReportTitle(NOW)).toBe('November 2026');
  });

  it('renders the five cards from the log and the weather, asking for the full 92 days', async () => {
    const out = json(await render());
    for (const eyebrow of ['MOWS', 'LONGEST GAP', 'CLIPPINGS', 'HEIGHT OF CUT', 'LAST 8 WEEKS']) {
      expect(out).toContain(`"${eyebrow}"`);
    }
    expect(out).toContain('11 days apart');
    // Gaps of 3 and 11 growing days: a median of 7, on your usual of 7.
    expect(out).toContain('"On your usual pace"');
    expect(out).toContain('"11 days"');
    expect(out).toContain('"Nov 3 to Nov 14"');
    expect(out).toContain('11.0 growing days - 1.6x your usual. At 2\\" that likely took off more than a third.');
    expect(out).toContain('Next time, raise the deck a notch for the first cut back.');
    expect(out).toContain('Record bags after 2 short and 2 long gaps to compare');
    expect(out).toContain('"0 short, 0 long so far"');
    expect(out).toContain('3.5\\" to 2\\"');
    expect(out).toContain('"Scalping risk"');
    expect(out).toContain('"Nov 30"');
    expect(out).not.toContain('This week');
    // The hook was told to fetch the full history.
    expect(mockGrowthCalls[mockGrowthCalls.length - 1][4]).toBe(true);
  });

  it('the pace line compares the month with your usual', async () => {
    const slower = [...LOG.slice(0, 5), mow(10, 10), mow(10, 20)];
    expect(json(await render(slower))).toContain(
      '"Slower than your usual - 10.0 growing days vs 7.0"',
    );
  });

  it('while the weather loads, the Pro lines show a muted dash', async () => {
    mockWeather = { phase: 'loading' };
    const out = json(await render());
    expect(out).toContain('"--"');
    expect(out).not.toContain('your usual');
  });

  it('a failed fetch with nothing cached: Try again, no 1/3 line, clippings need the weather', async () => {
    mockWeather = { phase: 'failed' };
    const t = await render();
    const out = json(t);
    expect(out).toContain('Could not load the weather.');
    expect(out).toContain('Needs the weather.');
    expect(out).not.toContain('more than a third');
    await press(t, 'Try again');
    expect(mockRetry).toHaveBeenCalled();
  });

  it('no classed grass type: no weather request, a link to the Lawn tab, and a hint on clippings', async () => {
    const t = await render(LOG, UNCLASSED);
    const out = json(t);
    expect(mockGrowthCalls.every((c) => c[0] === false)).toBe(true);
    expect(out).toContain('Set a grass type to see this');
    await press(t, 'Set a grass type to compare with your pace');
    expect(navigation.navigate).toHaveBeenCalledWith('Tabs', { screen: 'Lawn' });
  });

  it('offers the notification once a year while undetermined, and schedules on yes', async () => {
    expect(json(await render())).not.toContain("Get next month's report on the 1st");
    reminder.getPermission.mockResolvedValue('undetermined');
    asked.readAskedYear.mockResolvedValue(2026);
    expect(json(await render())).not.toContain("Get next month's report on the 1st");
    asked.readAskedYear.mockResolvedValue(null);
    // This month already has 2 mows, so a yes schedules January 1.
    const t = await render([...LOG, mow(11, 1), mow(11, 2)]);
    reminder.getPermission.mockResolvedValue('granted');
    await press(t, "Get next month's report on the 1st");
    expect(reminder.requestPermission).toHaveBeenCalled();
    expect(asked.writeAskedYear).toHaveBeenCalledWith(2026);
    expect(reminder.scheduleReport).toHaveBeenCalledWith(new Date(2027, 0, 1, 9).getTime(), expect.anything());
  });
});
