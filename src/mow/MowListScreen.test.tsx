import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import MowListScreen from './MowListScreen';
import type { Mow } from './models';

// Faithful focus effect (see useAsyncResource.test): runs on mount and when
// the callback changes, not on every render.
jest.mock('@react-navigation/native', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const React = require('react');
  return {
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(() => cb(), [cb]),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }),
}));

// The tab-bar clearance hook reads the in-progress timer store, which hydrates
// from AsyncStorage; use the in-memory mock shipped with the package.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('./asyncStorageRepositories', () => ({
  mowRepository: { listMows: jest.fn() },
  propertyRepository: { getOrCreateDefault: jest.fn() },
}));
// The shared timer store; each test says whether a mow is in progress.
const mockTimer = {
  loaded: true,
  state: { segments: [] as never[], runningSince: null as number | null },
};
jest.mock('./useInProgressTimer', () => ({
  useInProgressTimer: () => mockTimer,
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { mowRepository, propertyRepository } = require('./asyncStorageRepositories');

const navigation = { navigate: jest.fn() };

const local = (y: number, m: number, d: number) => new Date(y, m, d, 9, 14).getTime();

function mow(overrides: Partial<Mow> = {}): Mow {
  const startedAt = local(2026, 10, 28); // Sat Nov 28 2026
  return {
    id: 'mow-1',
    propertyId: 'prop-1',
    startedAt,
    endedAt: startedAt + 2538 * 1000,
    durationSeconds: 2538,
    ...overrides,
  };
}

const LAWN = { id: 'prop-1', zones: [{ id: 'z1', name: 'Lawn', vertices: [], areaSqFt: 6200 }] };
const WEATHER = { tempF: 58, condition: 'Clear', humidity: 40, capturedAt: 'x' };
const ACTIVITY = { steps: 3412, distanceMi: 1.62, capturedAt: 'x' };

const mounted: ReactTestRenderer[] = [];

async function renderList(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<MowListScreen navigation={navigation as never} route={{} as never} />);
  });
  mounted.push(tree);
  return tree;
}

// The list schedules a deferred render pass; unmount so it cannot fire after
// the test has finished.
afterEach(() => {
  act(() => {
    for (const tree of mounted.splice(0)) tree.unmount();
  });
});

const json = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());
/** Host nodes only, so a testID forwarded through a wrapper counts once. */
const hosts = (tree: ReactTestRenderer, testID: string) =>
  tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === testID);
/** The text content of every Text host under a node, in order. */
const texts = (node: ReactTestRenderer['root']) =>
  node
    .findAll((n) => (n.type as unknown) === 'Text')
    .map((n) => [n.props.children].flat().join(''));

beforeEach(() => {
  jest.clearAllMocks();
  mockTimer.loaded = true;
  mockTimer.state = { segments: [], runningSince: null };
  propertyRepository.getOrCreateDefault.mockResolvedValue(LAWN);
});

describe('MowListScreen - header', () => {
  it('draws Header/Large "Log" in every state', async () => {
    mowRepository.listMows.mockResolvedValue([mow()]);
    const header = (tree: ReactTestRenderer) =>
      tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'header');
    expect(header(await renderList())[0].props.children).toBe('Log');

    mowRepository.listMows.mockResolvedValue([]);
    expect(header(await renderList())[0].props.children).toBe('Log');

    mowRepository.listMows.mockRejectedValue(new Error('read failed'));
    expect(header(await renderList())[0].props.children).toBe('Log');
  });
});

describe('MowListScreen - month groups', () => {
  it('groups the feed by month with a count on the right', async () => {
    mowRepository.listMows.mockResolvedValue([
      mow({ id: 'a', startedAt: local(2026, 10, 28) }),
      mow({ id: 'b', startedAt: local(2026, 10, 21) }),
      mow({ id: 'c', startedAt: local(2026, 10, 14), job: 'leaf_cleanup' }),
      mow({ id: 'd', startedAt: local(2026, 9, 31) }),
    ]);
    const tree = await renderList();
    const months = hosts(tree, 'log-month').map((m) => texts(m));
    expect(months).toEqual([
      ['NOVEMBER 2026', '2 mows - 1 leaf cleanup'],
      ['OCTOBER 2026', '1 mow'],
    ]);
    expect(hosts(tree, 'log-card')).toHaveLength(4);
  });
});

describe('MowListScreen - feed card', () => {
  it('shows the day, three stats, the After photo, pills, and one line of notes', async () => {
    mowRepository.listMows.mockResolvedValue([
      mow({
        hocInches: 0.75,
        weather: WEATHER,
        activity: ACTIVITY,
        toolTypes: ['mower', 'trimmer'],
        afterPhotoUri: 'file:///app/after.jpg',
        notes: 'Dropped a notch.',
      }),
    ]);
    const tree = await renderList();
    const card = hosts(tree, 'log-card')[0];
    expect(texts(card)).toEqual([
      'NOV 28 - SATURDAY',
      '42:18', 'time',
      '6,200', 'sq ft',
      '1.62', 'miles',
      '0.75"', '58F', 'Mow', 'Trim',
      'Dropped a notch.',
    ]);
    expect(hosts(tree, 'log-card-photo')[0].props.source).toEqual({ uri: 'file:///app/after.jpg' });
    const notes = card.findAll(
      (n) => (n.type as unknown) === 'Text' && n.props.children === 'Dropped a notch.',
    )[0];
    expect(notes.props.numberOfLines).toBe(1);
  });

  it('omits what a session does not have: no stat, photo, pill, or "No notes" filler', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue({ id: 'prop-1', zones: [] });
    mowRepository.listMows.mockResolvedValue([mow()]);
    const tree = await renderList();
    expect(texts(hosts(tree, 'log-card')[0])).toEqual(['NOV 28 - SATURDAY', '42:18', 'time']);
    expect(hosts(tree, 'log-card-photo')).toHaveLength(0);
    expect(json(tree)).not.toContain('No notes');
  });

  it('drops a photo whose file will not load instead of leaving a blank block', async () => {
    mowRepository.listMows.mockResolvedValue([mow({ afterPhotoUri: 'file:///app/missing.jpg' })]);
    const tree = await renderList();
    act(() => hosts(tree, 'log-card-photo')[0].props.onError());
    expect(hosts(tree, 'log-card-photo')).toHaveLength(0);
    expect(hosts(tree, 'log-card')).toHaveLength(1);
  });

  it('spaces cards with a separator, not a content gap', async () => {
    mowRepository.listMows.mockResolvedValue([mow({ id: 'a' }), mow({ id: 'b' })]);
    const tree = await renderList();
    const list = tree.root.find((n) => n.props.sections !== undefined && n.props.ItemSeparatorComponent);
    const { StyleSheet } = require('react-native');
    expect(StyleSheet.flatten(list.props.contentContainerStyle).gap).toBeUndefined();
  });

  it('opens Mow detail for the tapped session', async () => {
    mowRepository.listMows.mockResolvedValue([mow({ id: 'mow-9' })]);
    const tree = await renderList();
    const pressable = tree.root.findAll(
      (n) => n.props.testID === 'log-card' && typeof n.props.onPress === 'function',
    )[0];
    act(() => pressable.props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('MowDetail', { mowId: 'mow-9' });
  });

  it('reads the card as one button', async () => {
    mowRepository.listMows.mockResolvedValue([mow({ activity: ACTIVITY })]);
    const tree = await renderList();
    const pressable = tree.root.findAll(
      (n) => n.props.testID === 'log-card' && typeof n.props.onPress === 'function',
    )[0];
    expect(pressable.props.accessibilityRole).toBe('button');
    expect(pressable.props.accessibilityLabel).toBe(
      'Mow, NOV 28, SATURDAY, 42:18 time, 6,200 sq ft, 1.62 miles',
    );
  });
});

describe('MowListScreen - leaf cleanup', () => {
  it('labels a leaf cleanup in the heading row and shows its methods as pills', async () => {
    mowRepository.listMows.mockResolvedValue([
      mow({ job: 'leaf_cleanup', leafMethods: ['sweeper', 'mulching_mower'] }),
    ]);
    const tree = await renderList();
    expect(hosts(tree, 'log-card-job')[0].props.children).toBe('Leaf cleanup');
    const all = texts(hosts(tree, 'log-card')[0]);
    expect(all).toContain('Sweeper');
    expect(all).toContain('Mulching mower');
    expect(all).not.toContain('Blower'); // not recorded
    // The job is the label, not also a pill.
    expect(all.filter((t) => t === 'Leaf cleanup')).toHaveLength(1);
  });

  it('shows the bags a leaf cleanup filled as a stat (D-100)', async () => {
    mowRepository.listMows.mockResolvedValue([mow({ job: 'leaf_cleanup', clippingBags: 4 })]);
    const tree = await renderList();
    const all = texts(hosts(tree, 'log-card')[0]);
    expect(all).toContain('4');
    expect(all).toContain('bags');
    expect(all).not.toContain('sq ft');
  });

  it('a mow carries no job label', async () => {
    mowRepository.listMows.mockResolvedValue([mow({ toolTypes: ['blower'] })]);
    const tree = await renderList();
    expect(hosts(tree, 'log-card-job')).toHaveLength(0);
    expect(json(tree)).not.toContain('Leaf cleanup');
  });
});

describe('MowListScreen - empty', () => {
  it('shows the empty copy and a Start mow button that opens the Mow tab', async () => {
    mowRepository.listMows.mockResolvedValue([]);
    const tree = await renderList();
    expect(json(tree)).toContain('No mows yet');
    expect(json(tree)).toContain('Start the timer to log your first mow.');
    act(() => tree.root.findByProps({ label: 'Start mow' }).props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('Mow');
  });

  it('drops the button while the first mow is in progress (the banner carries Finish)', async () => {
    mockTimer.state = { segments: [], runningSince: Date.now() };
    mowRepository.listMows.mockResolvedValue([]);
    const tree = await renderList();
    expect(json(tree)).toContain('No mows yet');
    expect(tree.root.findAllByProps({ label: 'Start mow' })).toHaveLength(0);
  });
});

describe('MowListScreen - load error', () => {
  it('shows the error state with Retry when the log read rejects', async () => {
    mowRepository.listMows.mockRejectedValue(new Error('read failed'));
    const tree = await renderList();
    expect(json(tree)).toContain("Couldn't load");

    mowRepository.listMows.mockResolvedValue([mow()]);
    await act(async () => {
      tree.root.findByProps({ label: 'Retry' }).props.onPress();
    });
    expect(hosts(tree, 'log-card')).toHaveLength(1);
  });

  it('shows the error state when the lawn read rejects', async () => {
    mowRepository.listMows.mockResolvedValue([mow()]);
    propertyRepository.getOrCreateDefault.mockRejectedValue(new Error('read failed'));
    const tree = await renderList();
    expect(json(tree)).toContain("Couldn't load");
  });
});

describe('MowListScreen - season opener', () => {
  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(new Date(2027, 2, 10, 12).getTime());
  });
  afterEach(() => {
    (Date.now as jest.Mock).mockRestore();
  });

  it('puts a Season opener pill first on the opener card only', async () => {
    const opener = mow({
      id: 'open',
      job: 'pre_emergent',
      startedAt: new Date(2027, 2, 1, 9).getTime(),
      endedAt: new Date(2027, 2, 1, 10).getTime(),
      preEmergent: { product: 'Prodiamine' },
    });
    const later = mow({
      id: 'later',
      job: 'pre_emergent',
      startedAt: new Date(2027, 2, 8, 9).getTime(),
      endedAt: new Date(2027, 2, 8, 10).getTime(),
    });
    mowRepository.listMows.mockResolvedValue([later, opener]);
    const tree = await renderList();
    const cards = hosts(tree, 'log-card');
    expect(texts(cards[0])).not.toContain('Season opener');
    const openerTexts = texts(cards[1]);
    expect(openerTexts).toContain('Season opener');
    expect(openerTexts.indexOf('Season opener')).toBeLessThan(openerTexts.indexOf('Prodiamine'));
  });
});
