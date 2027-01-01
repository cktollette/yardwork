import { Alert } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import MowDetailScreen from './MowDetailScreen';
import type { Mow, Position, Zone } from './models';

// Faithful focus effect (see useAsyncResource.test).
jest.mock('@react-navigation/native', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const React = require('react');
  return {
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(() => cb(), [cb]),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('./asyncStorageRepositories', () => ({
  mowRepository: { getMowById: jest.fn(), listMows: jest.fn() },
  propertyRepository: { getById: jest.fn() },
}));
// The share preview is covered by its own tests; a marker keeps this one free
// of view-shot and the native share sheet.
jest.mock('../share/ShareCardModal', () => {
  const { Text: MockText } = require('react-native');
  return {
    __esModule: true,
    default: ({ model }: { model: { heroValue: string } }) => (
      <MockText>{`SHARE_MODAL ${model.heroValue}`}</MockText>
    ),
  };
});

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { mowRepository, propertyRepository } = require('./asyncStorageRepositories');

const navigation = { setOptions: jest.fn(), goBack: jest.fn(), navigate: jest.fn() };

function mow(overrides: Partial<Mow> = {}): Mow {
  const startedAt = new Date(2026, 10, 28, 9, 14).getTime(); // Sat Nov 28 2026, 9:14 local
  return {
    id: 'mow-1',
    propertyId: 'prop-1',
    startedAt,
    endedAt: startedAt + 2538 * 1000,
    durationSeconds: 2538,
    ...overrides,
  };
}

const ring = (lon: number): Position[] => [
  [lon, 33],
  [lon + 0.0002, 33],
  [lon + 0.0002, 33.0002],
  [lon, 33.0002],
];
const FRONT: Zone = { id: 'front', name: 'Front', vertices: ring(-97), areaSqFt: 4100 };
const BACK: Zone = { id: 'back', name: 'Back', vertices: ring(-96.9995), areaSqFt: 2118 };
const WEATHER = { tempF: 58, condition: 'Clear', humidity: 40, capturedAt: 'x' };
const ACTIVITY = { steps: 3412, distanceMi: 1.62, capturedAt: 'x' };

const FULL = mow({
  hocInches: 0.75,
  clippingBags: 2,
  weather: WEATHER,
  activity: ACTIVITY,
  toolTypes: ['mower', 'trimmer'],
  notes: 'Dropped a notch to 0.75.',
  beforePhotoUri: 'file:///b.jpg',
  afterPhotoUri: 'file:///a.jpg',
});

async function renderDetail(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <MowDetailScreen
        navigation={navigation as never}
        route={{ params: { mowId: 'mow-1' } } as never}
      />,
    );
  });
  return tree;
}

const json = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());
const hosts = (tree: ReactTestRenderer, testID: string) =>
  tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === testID);
const texts = (node: ReactTestRenderer['root']) =>
  node
    .findAll((n) => (n.type as unknown) === 'Text')
    .map((n) => [n.props.children].flat().join(''));
const tab = (tree: ReactTestRenderer, label: string) =>
  tree.root.find(
    (n) =>
      n.props.accessibilityRole === 'tab' &&
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function',
  );
const photoUri = (tree: ReactTestRenderer) =>
  (hosts(tree, 'mow-detail-photo')[0].props.source as { uri: string }).uri;
/** The header's right action, rendered from the last setOptions call. */
function headerRight(): ReactTestRenderer {
  const calls = navigation.setOptions.mock.calls;
  const options = calls[calls.length - 1][0] as { headerRight: () => React.ReactElement };
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(options.headerRight());
  });
  return tree;
}

beforeEach(() => {
  jest.clearAllMocks();
  propertyRepository.getById.mockResolvedValue({ id: 'prop-1', zones: [FRONT, BACK] });
});

describe('MowDetailScreen - header', () => {
  it('titles the screen with the date and puts Edit on the right', async () => {
    mowRepository.getMowById.mockResolvedValue(FULL);
    await renderDetail();
    expect(navigation.setOptions).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'Nov 28, 2026' }),
    );
    const edit = headerRight();
    expect(json(edit)).toContain('Edit');
    const button = edit.root.find(
      (n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function',
    );
    expect(button.props.accessibilityLabel).toBe('Edit this mow');
    act(() => button.props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('MowEdit', { mowId: 'mow-1' });
  });

  it('is read first: no form controls on the screen', async () => {
    mowRepository.getMowById.mockResolvedValue(FULL);
    const tree = await renderDetail();
    expect(tree.root.findAllByProps({ label: 'Save changes' })).toHaveLength(0);
    expect(tree.root.findAll((n) => (n.type as unknown) === 'TextInput')).toHaveLength(0);
    expect(json(tree)).not.toContain('Delete');
  });
});

describe('MowDetailScreen - photo hero', () => {
  it('opens on After and toggles to Before when both exist', async () => {
    mowRepository.getMowById.mockResolvedValue(FULL);
    const tree = await renderDetail();
    expect(photoUri(tree)).toBe('file:///a.jpg');
    expect(tab(tree, 'After photo').props.accessibilityState).toEqual({ selected: true });

    act(() => tab(tree, 'Before photo').props.onPress());
    expect(photoUri(tree)).toBe('file:///b.jpg');
    expect(tab(tree, 'Before photo').props.accessibilityState).toEqual({ selected: true });
    expect(tab(tree, 'After photo').props.accessibilityState).toEqual({ selected: false });
    expect(hosts(tree, 'lawn-art')).toHaveLength(0);
  });

  it('shows a single photo with a tag naming it and no toggle', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ beforePhotoUri: 'file:///b.jpg' }));
    const tree = await renderDetail();
    expect(photoUri(tree)).toBe('file:///b.jpg');
    expect(tree.root.findAllByProps({ accessibilityRole: 'tab' })).toHaveLength(0);
    expect(json(tree)).toContain('"Before"');
  });

  it('falls back to the lawn when the photo file will not load', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ afterPhotoUri: 'file:///missing.jpg' }));
    const tree = await renderDetail();
    act(() => hosts(tree, 'mow-detail-photo')[0].props.onError());
    expect(hosts(tree, 'mow-detail-photo')).toHaveLength(0);
    expect(hosts(tree, 'lawn-art')).toHaveLength(1);
  });

  it('falls back to the other photo when one of two will not load', async () => {
    mowRepository.getMowById.mockResolvedValue(FULL);
    const tree = await renderDetail();
    act(() => hosts(tree, 'mow-detail-photo')[0].props.onError()); // After fails
    expect(photoUri(tree)).toBe('file:///b.jpg');
    expect(tree.root.findAllByProps({ accessibilityRole: 'tab' })).toHaveLength(0);
  });
});

describe('MowDetailScreen - lawn hero (no photo)', () => {
  it('draws the zones this mow covered, with a caption and an Add a photo link', async () => {
    mowRepository.getMowById.mockResolvedValue(mow());
    const tree = await renderDetail();
    expect(hosts(tree, 'lawn-art')).toHaveLength(1);
    expect(hosts(tree, 'lawn-art-zone')).toHaveLength(2);
    expect(json(tree)).toContain('Whole lawn - Front, Back');

    const link = tree.root.find(
      (n) => n.props.accessibilityLabel === 'Add a photo' && typeof n.props.onPress === 'function',
    );
    act(() => link.props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('MowEdit', { mowId: 'mow-1' });
  });

  it('draws only the covered zone for a partial mow', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ zoneIds: ['back'] }));
    const tree = await renderDetail();
    expect(hosts(tree, 'lawn-art-zone')).toHaveLength(1);
  });

  it('has no hero at all with no photo and no lawn', async () => {
    propertyRepository.getById.mockResolvedValue({ id: 'prop-1', zones: [] });
    mowRepository.getMowById.mockResolvedValue(mow());
    const tree = await renderDetail();
    expect(hosts(tree, 'lawn-art')).toHaveLength(0);
    expect(hosts(tree, 'mow-detail-photo')).toHaveLength(0);
    expect(json(tree)).not.toContain('Add a photo');
  });
});

describe('MowDetailScreen - summary card', () => {
  it('leads with the time, then the two stat rows', async () => {
    mowRepository.getMowById.mockResolvedValue(FULL);
    const tree = await renderDetail();
    const all = texts(tree.root);
    expect(all).toEqual(
      expect.arrayContaining(['MOW TIME', '42:18', 'Saturday - started 9:14 AM']),
    );
    expect(texts(hosts(tree, 'mow-detail-lawn-stats')[0])).toEqual([
      '6,218', 'sq ft', '147', 'sq ft/min', '0.75"', 'height of cut',
    ]);
    expect(texts(hosts(tree, 'mow-detail-effort-stats')[0])).toEqual([
      '3,412', 'steps', '1.62', 'miles', '2', 'bags',
    ]);
  });

  it('names Apple Health as the source only when a number came from it', async () => {
    mowRepository.getMowById.mockResolvedValue(FULL);
    expect(texts((await renderDetail()).root)).toContain('Activity from Apple Health');
    mowRepository.getMowById.mockResolvedValue({ ...FULL, activity: undefined });
    const bagsOnly = texts((await renderDetail()).root);
    expect(bagsOnly).toContain('bags');
    expect(bagsOnly).not.toContain('Activity from Apple Health');
  });

  it('adds active calories from Health between miles and bags', async () => {
    mowRepository.getMowById.mockResolvedValue({
      ...FULL,
      activity: { ...ACTIVITY, activeEnergyKcal: 412 },
    });
    const tree = await renderDetail();
    expect(texts(hosts(tree, 'mow-detail-effort-stats')[0])).toEqual([
      '3,412', 'steps', '1.62', 'miles', '412', 'cal', '2', 'bags',
    ]);
    const cell = tree.root.find(
      (n) => typeof n.type === 'string' && n.props.accessibilityLabel === '412 calories',
    );
    expect(cell).toBeTruthy();
  });

  it('shows only the cells that have a value', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ clippingBags: 0 }));
    const tree = await renderDetail();
    expect(texts(hosts(tree, 'mow-detail-lawn-stats')[0])).toEqual([
      '6,218', 'sq ft', '147', 'sq ft/min',
    ]);
    expect(texts(hosts(tree, 'mow-detail-effort-stats')[0])).toEqual(['0', 'bags']);
  });

  it('drops a stat row that has no cells', async () => {
    propertyRepository.getById.mockResolvedValue({ id: 'prop-1', zones: [] });
    mowRepository.getMowById.mockResolvedValue(mow());
    const tree = await renderDetail();
    expect(hosts(tree, 'mow-detail-lawn-stats')).toHaveLength(0);
    expect(hosts(tree, 'mow-detail-effort-stats')).toHaveLength(0);
    expect(hosts(tree, 'stat-row-divider')).toHaveLength(0);
    // Never a filler for a missing value.
    expect(json(tree)).not.toMatch(/"--"|"-"|null sq ft|NaN/);
  });
});

describe('MowDetailScreen - details card', () => {
  it('lists weather, zones, tools as pills, and notes', async () => {
    mowRepository.getMowById.mockResolvedValue(FULL);
    const tree = await renderDetail();
    expect(hosts(tree, 'mow-weather')[0].props.children).toBe('58F - Clear');
    expect(hosts(tree, 'mow-zones')[0].props.children).toBe('Front, Back');
    expect(texts(hosts(tree, 'mow-tools')[0])).toEqual(['Mow', 'Trim']);
    expect(hosts(tree, 'mow-notes')[0].props.children).toBe('Dropped a notch to 0.75.');
    expect(texts(tree.root)).toEqual(
      expect.arrayContaining(['Weather', 'Zones', 'Tools', 'Notes']),
    );
  });

  it('drops the rows that have no data', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ notes: 'Only a note.' }));
    propertyRepository.getById.mockResolvedValue({ id: 'prop-1', zones: [FRONT] });
    const tree = await renderDetail();
    const all = texts(tree.root);
    expect(all).toContain('Notes');
    expect(all).not.toContain('Weather');
    expect(all).not.toContain('Zones');
    expect(all).not.toContain('Tools');
  });

  it('drops the whole card when there is nothing to list', async () => {
    propertyRepository.getById.mockResolvedValue({ id: 'prop-1', zones: [FRONT] });
    mowRepository.getMowById.mockResolvedValue(mow());
    const tree = await renderDetail();
    const all = texts(tree.root);
    for (const label of ['Weather', 'Zones', 'Tools', 'Method', 'Notes']) {
      expect(all).not.toContain(label);
    }
  });
});

describe('MowDetailScreen - leaf cleanup', () => {
  it('names the job and lists its methods', async () => {
    mowRepository.getMowById.mockResolvedValue(
      mow({ job: 'leaf_cleanup', leafMethods: ['blower'], clippingBags: 6 }),
    );
    const tree = await renderDetail();
    const all = texts(tree.root);
    expect(all).toContain('LEAF CLEANUP TIME');
    expect(all).toContain('Method');
    expect(all).not.toContain('Tools');
    expect(texts(hosts(tree, 'mow-tools')[0])).toEqual(['Blower']);
    // No mowing pace and no height of cut for a leaf cleanup (D-096).
    expect(texts(hosts(tree, 'mow-detail-lawn-stats')[0])).toEqual(['6,218', 'sq ft']);
    expect(tree.root.findByProps({ label: 'Share leaf cleanup' })).toBeTruthy();
    expect(
      headerRight().root.find((n) => n.props.accessibilityRole === 'button' && n.props.onPress)
        .props.accessibilityLabel,
    ).toBe('Edit this leaf cleanup');
  });
});

describe('MowDetailScreen - share', () => {
  it('has one filled button, Share mow, which opens the share card', async () => {
    mowRepository.getMowById.mockResolvedValue(FULL);
    mowRepository.listMows.mockResolvedValue([FULL]);
    const tree = await renderDetail();
    expect(tree.root.findAllByProps({ variant: 'primary' })).toHaveLength(1);
    await act(async () => {
      tree.root.findByProps({ label: 'Share mow' }).props.onPress();
    });
    expect(json(tree)).toContain('SHARE_MODAL 42:18');
  });

  it('opens from the session on screen, without reading the whole log', async () => {
    mowRepository.getMowById.mockResolvedValue(FULL);
    mowRepository.listMows.mockRejectedValue(new Error('read failed'));
    const tree = await renderDetail();
    mowRepository.listMows.mockClear();
    await act(async () => {
      tree.root.findByProps({ label: 'Share mow' }).props.onPress();
    });
    expect(mowRepository.listMows).not.toHaveBeenCalled();
    expect(json(tree)).toContain('SHARE_MODAL 42:18');
  });
});

describe('MowDetailScreen - loading, error, and gone', () => {
  it('shows the error state with Retry when the read rejects', async () => {
    mowRepository.getMowById.mockRejectedValueOnce(new Error('read failed'));
    const tree = await renderDetail();
    expect(json(tree)).toContain("Couldn't load");

    mowRepository.getMowById.mockResolvedValue(FULL);
    await act(async () => {
      tree.root.findByProps({ label: 'Retry' }).props.onPress();
    });
    expect(json(tree)).toContain('MOW TIME');
  });

  it('shows the error state when the lawn read rejects', async () => {
    mowRepository.getMowById.mockResolvedValue(FULL);
    propertyRepository.getById.mockRejectedValue(new Error('read failed'));
    const tree = await renderDetail();
    expect(json(tree)).toContain("Couldn't load");
  });

  it('still renders when the property is gone (no lawn)', async () => {
    mowRepository.getMowById.mockResolvedValue(mow());
    propertyRepository.getById.mockResolvedValue(null);
    const tree = await renderDetail();
    expect(json(tree)).toContain('MOW TIME');
    expect(hosts(tree, 'lawn-art')).toHaveLength(0);
  });

  it('says so when the session is no longer in the log, with a way back', async () => {
    mowRepository.getMowById.mockResolvedValue(null);
    const tree = await renderDetail();
    expect(json(tree)).toContain('This mow is no longer in your log.');
    act(() => tree.root.findByProps({ label: 'Back' }).props.onPress());
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('copy is ASCII only', async () => {
    mowRepository.getMowById.mockResolvedValue(FULL);
    const tree = await renderDetail();
    // eslint-disable-next-line no-control-regex
    expect(json(tree)).not.toMatch(/[^\x00-\x7F]/);
  });
});

describe('MowDetailScreen - season opener', () => {
  // The opener is this calendar year's: pin the clock to the fixtures' year.
  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(new Date(2026, 11, 9, 12).getTime());
  });
  afterEach(() => {
    (Date.now as jest.Mock).mockRestore();
  });

  it('reads the log only for a pre-emergent, and shows the Season row on the opener', async () => {
    // Only a January to June pre-emergent opens the season (D-119).
    const opener = mow({
      job: 'pre_emergent',
      preEmergent: { product: 'Prodiamine' },
      startedAt: new Date(2026, 2, 7, 9, 14).getTime(),
    });
    mowRepository.getMowById.mockResolvedValue(opener);
    mowRepository.listMows.mockResolvedValue([opener]);
    const tree = await renderDetail();
    expect(mowRepository.listMows).toHaveBeenCalledTimes(1);
    expect(json(tree)).toContain('"Season"');
    expect(json(tree)).toContain('"2026 season opener"');
    expect(json(tree).indexOf('"Season"')).toBeLessThan(json(tree).indexOf('"Product"'));
  });

  it('a later pre-emergent has no Season row', async () => {
    const later = mow({ job: 'pre_emergent' });
    mowRepository.getMowById.mockResolvedValue(later);
    mowRepository.listMows.mockResolvedValue([
      later,
      mow({ id: 'first', job: 'pre_emergent', startedAt: new Date(2026, 2, 5).getTime() }),
    ]);
    const tree = await renderDetail();
    expect(json(tree)).not.toContain('season opener');
  });

  it('a fall pre-emergent has no Season row, even as the only one that year', async () => {
    const fall = mow({ job: 'pre_emergent', startedAt: new Date(2026, 8, 19, 9).getTime() });
    mowRepository.getMowById.mockResolvedValue(fall);
    mowRepository.listMows.mockResolvedValue([fall]);
    const tree = await renderDetail();
    expect(mowRepository.listMows).toHaveBeenCalledTimes(1);
    expect(json(tree)).toContain('PRE-EMERGENT TIME');
    expect(json(tree)).not.toContain('season opener');
  });

  it('a mow never reads the log', async () => {
    mowRepository.getMowById.mockResolvedValue(FULL);
    await renderDetail();
    expect(mowRepository.listMows).not.toHaveBeenCalled();
  });
});

describe('MowDetailScreen - Done row (D-117)', () => {
  it('lists the checked items as pills after Tools', async () => {
    mowRepository.getMowById.mockResolvedValue({ ...FULL, checks: ['sharpen_blade', 'raise_deck'] });
    const tree = await renderDetail();
    expect(texts(hosts(tree, 'mow-done')[0])).toEqual(['Raised deck', 'Sharpened blade']);
    const all = texts(tree.root);
    expect(all.indexOf('Done')).toBeGreaterThan(all.indexOf('Tools'));
  });

  it('no checks: no row', async () => {
    mowRepository.getMowById.mockResolvedValue(FULL);
    const tree = await renderDetail();
    expect(hosts(tree, 'mow-done')).toHaveLength(0);
    expect(texts(tree.root)).not.toContain('Done');
  });
});

