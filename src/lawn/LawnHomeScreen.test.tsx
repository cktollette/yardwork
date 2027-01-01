import { Alert, StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Button from '../components/Button';
import { colors } from '../theme';
import LawnArt from './LawnArt';
import LawnHomeScreen from './LawnHomeScreen';
import type { Position, Property, Zone } from '../mow/models';

// Run the focus effect once, like a mount effect. (The loader builds a fresh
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

// prompts.ts (via hasLawn) imports AsyncStorage; use the in-memory mock.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('../mow/asyncStorageRepositories', () => ({
  propertyRepository: {
    getOrCreateDefault: jest.fn(),
    updateZone: jest.fn(),
    deleteZone: jest.fn(),
  },
  mowRepository: { listMows: jest.fn() },
}));
jest.mock('../photos', () => ({
  photoStore: { exists: (uri: string) => !uri.includes('gone') },
}));
jest.mock('../equipment/asyncStorageRepositories', () => ({
  equipmentRepository: { list: jest.fn() },
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { mowRepository, propertyRepository } = require('../mow/asyncStorageRepositories');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { equipmentRepository } = require('../equipment/asyncStorageRepositories');

const navigation = { navigate: jest.fn() };

const square = (lon: number): Position[] => [
  [lon, 33],
  [lon + 0.0002, 33],
  [lon + 0.0002, 33.0002],
  [lon, 33.0002],
];

function zone(over: Partial<Zone> = {}): Zone {
  return { id: 'z1', name: 'Lawn', vertices: [], areaSqFt: 1000, ...over };
}

function property(zones: Zone[]): Property {
  return { id: 'p1', name: 'My Lawn', createdAt: 0, zones };
}

async function renderLawn(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<LawnHomeScreen navigation={navigation as never} route={{} as never} />);
  });
  await act(async () => {});
  return tree;
}
const json = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());
const flat = (style: unknown) => StyleSheet.flatten(style as never) as Record<string, unknown>;
// A control carries its label on its component and its host view: take the first.
const byLabel = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAllByProps({ accessibilityLabel: label })[0];
const press = async (tree: ReactTestRenderer, testID: string) =>
  act(async () => {
    tree.root.findAllByProps({ testID })[0].props.onPress();
  });
const editorOpen = (tree: ReactTestRenderer, zoneId: string) =>
  tree.root.findAllByProps({ testID: `zone-editor-${zoneId}` }).length > 0;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  equipmentRepository.list.mockResolvedValue([{}, {}, {}]);
  mowRepository.listMows.mockResolvedValue([]);
});

afterEach(() => jest.restoreAllMocks());

const TWO_ZONES = [
  zone({ id: 'z1', name: 'Front', areaSqFt: 1200, vertices: square(-97), grassType: 'Bermuda' }),
  zone({ id: 'z2', name: 'Back', areaSqFt: 3400, vertices: square(-96.9995) }),
];

describe('LawnHomeScreen - hero', () => {
  it('draws Header/Large itself (the tab has no navigator header)', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    const tree = await renderLawn();
    const header = tree.root.findAllByProps({ accessibilityRole: 'header' })[0];
    expect(header.props.children).toBe('Lawn');
  });

  it('shows LawnArt with a name tag per zone in a 150 pt ground panel', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    const tree = await renderLawn();
    const art = tree.root.findAllByType(LawnArt).find((n) => n.props.showNames)!;
    expect(art.props).toMatchObject({ height: 150, showNames: true });
    expect(art.props.zones.map((z: Zone) => z.name)).toEqual(['Front', 'Back']);
    expect(art.props.accessibilityLabel).toBe('Your lawn: Front, Back');
    expect(flat(art.parent!.props.style)).toMatchObject({
      height: 150,
      backgroundColor: colors.background,
    });
  });

  it('totals the area and counts the zones', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    const tree = await renderLawn();
    expect(json(tree)).toContain('TOTAL LAWN AREA');
    // Total = 1200 + 3400.
    expect(tree.root.findAllByProps({ testID: 'lawn-total' })[0].props.children).toBe('4,600 sq ft');
    expect(json(tree)).toContain('2 zones');
  });

  it('says 1 zone for one', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property([TWO_ZONES[0]]));
    const shown = json(await renderLawn());
    expect(shown).toContain('1 zone');
    expect(shown).not.toContain('1 zones');
  });

  it('zones that cannot be drawn get the totals with no art and no blank panel', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(
      property([zone({ id: 'z1', name: 'Front', areaSqFt: 1200 })]),
    );
    const tree = await renderLawn();
    expect(tree.root.findAllByType(LawnArt)).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'lawn-total' })[0].props.children).toBe('1,200 sq ft');
  });
});

describe('LawnHomeScreen - zone cards', () => {
  it('shows each zone name and area, and its grass type as a pill', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    const tree = await renderLawn();
    expect(tree.root.findAllByProps({ testID: 'zone-area-z1' })[0].props.children).toBe('1,200 sq ft');
    expect(tree.root.findAllByProps({ testID: 'zone-area-z2' })[0].props.children).toBe('3,400 sq ft');
    expect(byLabel(tree, 'Grass type Bermuda, change for Front')).toBeDefined();
    // No grass type yet: the slot says how to add one, never an empty pill.
    expect(byLabel(tree, 'Add grass type for Back')).toBeDefined();
    expect(json(tree)).toContain('Add grass type');
  });

  it('keeps the editor closed until the card is tapped, then shows name and grass type', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    const tree = await renderLawn();
    expect(editorOpen(tree, 'z1')).toBe(false);
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Zone name for Front' })).toHaveLength(0);

    await press(tree, 'zone-z1');
    expect(editorOpen(tree, 'z1')).toBe(true);
    expect(editorOpen(tree, 'z2')).toBe(false);
    expect(tree.root.findAllByProps({ testID: 'zone-z1' })[0].props.accessibilityState).toEqual({
      expanded: true,
    });
    expect(byLabel(tree, 'Zone name for Front')).toBeDefined();
    expect(byLabel(tree, 'Grass type Zoysia for Front')).toBeDefined();

    await press(tree, 'zone-z1');
    expect(editorOpen(tree, 'z1')).toBe(false);
  });

  it('the grass type slot opens the editor too', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    const tree = await renderLawn();
    await act(async () => {
      byLabel(tree, 'Add grass type for Back').props.onPress();
    });
    expect(editorOpen(tree, 'z2')).toBe(true);
  });

  it('Retrace is primary, Delete is quiet, and each names its zone for VoiceOver', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    const tree = await renderLawn();
    const textColor = (label: string) => {
      const text = tree.root
        .findAll((n) => (n.type as unknown) === 'Text' && n.props.children === label)[0];
      return flat(text.props.style).color;
    };
    expect(textColor('Retrace')).toBe(colors.primary);
    expect(textColor('Delete')).toBe(colors.textSecondary);
    expect(byLabel(tree, 'Retrace Back')).toBeDefined();
    expect(byLabel(tree, 'Delete Back')).toBeDefined();
  });

  it('opens the draw editor for the tapped zone (retrace round-trips zoneId)', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    const tree = await renderLawn();
    await press(tree, 'retrace-z2'); // the "Back" zone

    expect(navigation.navigate).toHaveBeenCalledWith('LawnDraw', {
      propertyId: 'p1',
      mode: 'edit',
      zoneId: 'z2',
    });
  });

  it('confirms before deleting a zone, then removes it', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    propertyRepository.deleteZone.mockResolvedValue(property([TWO_ZONES[0]]));

    const tree = await renderLawn();
    await press(tree, 'delete-z2'); // delete "Back"

    // A confirm dialog is shown; nothing deleted until the user confirms.
    expect(Alert.alert).toHaveBeenCalled();
    expect(propertyRepository.deleteZone).not.toHaveBeenCalled();

    // Invoke the destructive "Delete" button from the alert.
    const buttons = (Alert.alert as jest.Mock).mock.calls[0][2] as Array<{
      text: string;
      onPress?: () => void;
    }>;
    await act(async () => {
      buttons.find((b) => b.text === 'Delete')?.onPress?.();
    });
    expect(propertyRepository.deleteZone).toHaveBeenCalledWith('p1', 'z2');
  });

  it('renames a zone via the inline field on end-editing', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property([zone({ id: 'z1', name: 'Lawn' })]));
    propertyRepository.updateZone.mockResolvedValue(property([zone({ id: 'z1', name: 'Front' })]));

    const tree = await renderLawn();
    await press(tree, 'zone-z1');
    const input = () => byLabel(tree, 'Zone name for Lawn');
    await act(async () => {
      input().props.onChangeText('Front');
    });
    await act(async () => {
      input().props.onEndEditing();
    });

    expect(propertyRepository.updateZone).toHaveBeenCalledWith('p1', 'z1', { name: 'Front' });
  });

  it('closing the editor keeps a name that was typed but never submitted', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property([zone({ id: 'z1', name: 'Lawn' })]));
    propertyRepository.updateZone.mockResolvedValue(property([zone({ id: 'z1', name: 'Side' })]));

    const tree = await renderLawn();
    await press(tree, 'zone-z1');
    await act(async () => {
      byLabel(tree, 'Zone name for Lawn').props.onChangeText('  Side ');
    });
    await press(tree, 'zone-z1');

    expect(propertyRepository.updateZone).toHaveBeenCalledWith('p1', 'z1', { name: 'Side' });
  });

  it('Done on the keyboard then a tap on the name line sends the rename once', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property([zone({ id: 'z1', name: 'Lawn' })]));
    let finish!: (p: Property) => void;
    propertyRepository.updateZone.mockImplementation(
      () => new Promise<Property>((resolve) => (finish = resolve)),
    );

    const tree = await renderLawn();
    await press(tree, 'zone-z1');
    await act(async () => {
      byLabel(tree, 'Zone name for Lawn').props.onChangeText('Front');
    });
    await act(async () => {
      byLabel(tree, 'Zone name for Lawn').props.onEndEditing();
    });
    await press(tree, 'zone-z1'); // while the first write is still in flight
    expect(propertyRepository.updateZone).toHaveBeenCalledTimes(1);
    expect(editorOpen(tree, 'z1')).toBe(true);

    await act(async () => finish(property([zone({ id: 'z1', name: 'Front' })])));
    expect(propertyRepository.updateZone).toHaveBeenCalledTimes(1);
    expect(editorOpen(tree, 'z1')).toBe(false);
  });

  it('ignores a blank name and snaps back', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property([zone({ id: 'z1', name: 'Lawn' })]));
    const tree = await renderLawn();
    await press(tree, 'zone-z1');
    await act(async () => {
      byLabel(tree, 'Zone name for Lawn').props.onChangeText('   ');
    });
    await act(async () => {
      byLabel(tree, 'Zone name for Lawn').props.onEndEditing();
    });
    expect(propertyRepository.updateZone).not.toHaveBeenCalled();
    expect(byLabel(tree, 'Zone name for Lawn').props.value).toBe('Lawn');
  });
});

describe('LawnHomeScreen - zone grass type', () => {
  it('persists a selected grass type to the zone', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(
      property([zone({ id: 'z1', name: 'Front' })]),
    );
    propertyRepository.updateZone.mockResolvedValue(
      property([zone({ id: 'z1', name: 'Front', grassType: 'Bermuda' })]),
    );

    const tree = await renderLawn();
    await press(tree, 'zone-z1');
    await act(async () => {
      byLabel(tree, 'Grass type Bermuda for Front').props.onPress();
    });

    expect(propertyRepository.updateZone).toHaveBeenCalledWith('p1', 'z1', {
      grassType: 'Bermuda',
    });
  });

  it('clears the grass type when the selected chip is tapped again (deselect)', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(
      property([zone({ id: 'z1', name: 'Front', grassType: 'Zoysia' })]),
    );
    propertyRepository.updateZone.mockResolvedValue(
      property([zone({ id: 'z1', name: 'Front' })]),
    );

    const tree = await renderLawn();
    await press(tree, 'zone-z1');
    await act(async () => {
      byLabel(tree, 'Grass type Zoysia for Front').props.onPress();
    });

    expect(propertyRepository.updateZone).toHaveBeenCalledWith('p1', 'z1', {
      grassType: undefined,
    });
  });

  it('shows no grass type selected when the zone has none', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(
      property([zone({ id: 'z1', name: 'Front' })]),
    );

    const tree = await renderLawn();
    await press(tree, 'zone-z1');
    const bermuda = tree.root
      .findAllByProps({ accessibilityLabel: 'Grass type Bermuda for Front' })
      .find((n) => typeof n.props.style === 'function')!;
    expect(bermuda.props.accessibilityState).toMatchObject({ selected: false });
  });
});

describe('LawnHomeScreen - failed writes are never silent', () => {
  it('a failed rename says so and leaves the editor open with what was typed', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property([zone({ id: 'z1', name: 'Lawn' })]));
    propertyRepository.updateZone.mockRejectedValue(new Error('disk full'));

    const tree = await renderLawn();
    await press(tree, 'zone-z1');
    await act(async () => {
      byLabel(tree, 'Zone name for Lawn').props.onChangeText('Front');
    });
    await act(async () => {
      byLabel(tree, 'Zone name for Lawn').props.onEndEditing();
    });

    expect(Alert.alert).toHaveBeenCalledWith("Couldn't rename zone", 'Please try again.');
    expect(editorOpen(tree, 'z1')).toBe(true);
    expect(byLabel(tree, 'Zone name for Lawn').props.value).toBe('Front');
  });

  it('closing the editor on a rename that fails keeps it open with what was typed', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property([zone({ id: 'z1', name: 'Lawn' })]));
    propertyRepository.updateZone.mockRejectedValue(new Error('disk full'));

    const tree = await renderLawn();
    await press(tree, 'zone-z1');
    await act(async () => {
      byLabel(tree, 'Zone name for Lawn').props.onChangeText('Front');
    });
    await press(tree, 'zone-z1'); // close: commits the typed name first

    expect(propertyRepository.updateZone).toHaveBeenCalledWith('p1', 'z1', { name: 'Front' });
    expect(Alert.alert).toHaveBeenCalledWith("Couldn't rename zone", 'Please try again.');
    expect(editorOpen(tree, 'z1')).toBe(true);
    expect(byLabel(tree, 'Zone name for Lawn').props.value).toBe('Front');
  });

  it('a failed grass type save says so', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property([zone({ id: 'z1', name: 'Front' })]));
    propertyRepository.updateZone.mockRejectedValue(new Error('disk full'));

    const tree = await renderLawn();
    await press(tree, 'zone-z1');
    await act(async () => {
      byLabel(tree, 'Grass type Bermuda for Front').props.onPress();
    });

    expect(Alert.alert).toHaveBeenCalledWith("Couldn't save grass type", 'Please try again.');
  });

  it('a failed delete says so and the zone stays', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    propertyRepository.deleteZone.mockRejectedValue(new Error('disk full'));

    const tree = await renderLawn();
    await press(tree, 'delete-z2');
    const buttons = (Alert.alert as jest.Mock).mock.calls[0][2] as Array<{
      text: string;
      onPress?: () => void;
    }>;
    await act(async () => {
      await buttons.find((b) => b.text === 'Delete')?.onPress?.();
    });

    expect(Alert.alert).toHaveBeenLastCalledWith("Couldn't delete zone", 'Please try again.');
    expect(json(tree)).toContain('Back');
  });
});

describe('LawnHomeScreen - actions', () => {
  it('Add zone is a secondary button that opens the draw editor in create mode', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    const tree = await renderLawn();
    const add = tree.root.findAllByType(Button).find((b) => b.props.label === 'Add zone')!;
    expect(add.props.variant).toBe('secondary');
    act(() => add.props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('LawnDraw', { propertyId: 'p1', mode: 'create' });
    // A drawn lawn has no filled button: nothing here is the screen's one action.
    expect(tree.root.findAllByType(Button).filter((b) => b.props.variant === 'primary')).toHaveLength(0);
  });

  it('the garage row shows the piece count and opens the Garage', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    const tree = await renderLawn();
    expect(json(tree)).toContain('Equipment garage');
    expect(json(tree)).toContain('3 pieces');
    act(() => byLabel(tree, 'Equipment garage').props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('Garage');
  });

  it('keeps a focused name field above the keyboard', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    const tree = await renderLawn();
    const scroll = tree.root.findAll(
      (n) => typeof n.type === 'string' && n.props.contentContainerStyle !== undefined,
    )[0];
    expect(scroll.props.automaticallyAdjustKeyboardInsets).toBe(true);
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
  });

  it('the name line takes taps across the card padding, and the actions have room', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    const tree = await renderLawn();
    expect(tree.root.findAllByProps({ testID: 'zone-z1' })[0].props.hitSlop).toEqual({
      top: 20,
      left: 20,
      right: 20,
      bottom: 6,
    });
    const action = { top: 6, bottom: 12, left: 12, right: 12 };
    expect(tree.root.findAllByProps({ testID: 'retrace-z1' })[0].props.hitSlop).toEqual(action);
    expect(tree.root.findAllByProps({ testID: 'delete-z1' })[0].props.hitSlop).toEqual(action);
  });

  it('pads the scroll content so the last row clears the floating tab bar', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    const tree = await renderLawn();
    const scroll = tree.root.findAll(
      (n) => typeof n.type === 'string' && n.props.contentContainerStyle !== undefined,
    )[0];
    expect(flat(scroll.props.contentContainerStyle).paddingBottom).toBe(110);
  });
});

describe('LawnHomeScreen - empty', () => {
  it('shows dashed outlines, the explainer, and one primary Draw your lawn', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property([]));
    equipmentRepository.list.mockResolvedValue([]);

    const tree = await renderLawn();
    const shown = json(tree);
    expect(shown).toContain('Trace your lawn once to unlock');
    expect(tree.root.findAllByProps({ testID: 'lawn-total' })).toHaveLength(0);
    expect(tree.root.findAllByType(LawnArt)).toHaveLength(0);

    const outlines = tree.root.findAll(
      (n) => (n.type as { displayName?: string }).displayName === 'Path' && n.props.strokeDasharray,
    );
    expect(outlines).toHaveLength(2);
    expect(outlines[0].props).toMatchObject({ fill: 'none', stroke: colors.placeholderStroke });

    const buttons = tree.root.findAllByType(Button);
    expect(buttons.map((b) => `${b.props.label}:${b.props.variant}`)).toEqual([
      'Draw your lawn:primary',
    ]);
    act(() => buttons[0].props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('LawnDraw', { propertyId: 'p1', mode: 'create' });
  });

  it('keeps the garage row, with its empty subtitle', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property([]));
    equipmentRepository.list.mockResolvedValue([]);
    const shown = json(await renderLawn());
    expect(shown).toContain('Equipment garage');
    expect(shown).toContain('Garage is empty');
  });

  it('all copy is ASCII, drawn and empty', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property([]));
    // eslint-disable-next-line no-control-regex
    expect(json(await renderLawn())).toMatch(/^[\x00-\x7F]*$/);
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    const tree = await renderLawn();
    await press(tree, 'zone-z1');
    // eslint-disable-next-line no-control-regex
    expect(json(tree)).toMatch(/^[\x00-\x7F]*$/);
  });
});

describe('LawnHomeScreen - load error', () => {
  it('renders the error state under the header (not an eternal blank) when the read rejects', async () => {
    propertyRepository.getOrCreateDefault.mockRejectedValue(new Error('read failed'));

    const tree = await renderLawn();
    const shown = json(tree);
    expect(shown).toContain('Lawn');
    expect(shown).toContain("Couldn't load");
    expect(shown).toContain('Retry');
  });

  it('a failed equipment read is an error too, never a silent zero', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    equipmentRepository.list.mockRejectedValue(new Error('read failed'));
    expect(json(await renderLawn())).toContain("Couldn't load");
  });
});

describe('LawnHomeScreen - the Lawn Album card (D-135)', () => {
  const DAY = 86_400_000;
  const session = (i: number, extra: Record<string, unknown> = {}) => ({
    id: `m${i}`,
    startedAt: Date.UTC(2026, 5, 1) + i * DAY,
    afterPhotoUri: `file:///p/after-${i}.jpg`,
    ...extra,
  });
  const card = (t: ReactTestRenderer) =>
    t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'lawn-album-card')[0];
  const tiles = (t: ReactTestRenderer) =>
    t.root.findAll((n) => typeof n.type === 'string' && typeof n.props.source?.uri === 'string');

  it('with no photos: the line on how photos get here, not pressable', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    mowRepository.listMows.mockResolvedValue([{ id: 'x', startedAt: 1 }]);
    const t = await renderLawn();
    expect(json(t)).toContain('Photos from your mows collect here.');
    expect(card(t).props.onPress).toBeUndefined();
    expect(json(t)).not.toContain('photos"');
  });

  it('3 photos: 3 tiles, no +, the count, and a tap opens the album', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    mowRepository.listMows.mockResolvedValue([session(1), session(2), session(3)]);
    const t = await renderLawn();
    expect(tiles(t)).toHaveLength(3);
    expect(t.root.findAllByProps({ testID: 'lawn-album-more' })).toHaveLength(0);
    expect(json(t)).toContain('3 photos');
    const pressable = t.root.findAll(
      (n) => n.props.accessibilityLabel === 'Lawn Album, 3 photos' && n.props.onPress,
    )[0];
    await act(async () => pressable.props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('LawnAlbum');
  });

  it('5 photos: +2 on the fourth tile, newest first; a missing file is left out', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    mowRepository.listMows.mockResolvedValue([
      session(1),
      session(2, { beforePhotoUri: 'file:///p/before-2.jpg' }),
      session(3),
      session(4),
      session(5, { beforePhotoUri: 'file:///p/gone.jpg' }),
    ]);
    const t = await renderLawn();
    expect(json(t)).toContain('6 photos');
    expect(json(t)).toContain('+3');
    expect(tiles(t)[0].props.source.uri).toBe('file:///p/after-5.jpg');
  });

  it('1 photo reads `1 photo`; the card shows with no lawn drawn too', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property([]));
    mowRepository.listMows.mockResolvedValue([session(1)]);
    const t = await renderLawn();
    expect(
      t.root.findAll((n) => n.props.accessibilityLabel === 'Lawn Album, 1 photo').length,
    ).toBeGreaterThan(0);
    // Under the Draw your lawn card.
    const text = json(t);
    expect(text.indexOf('Trace your lawn once')).toBeLessThan(text.indexOf('LAWN ALBUM'));
    expect(card(t)).toBeDefined();
  });
});

describe('LawnHomeScreen - the Pattern card (D-139)', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const AsyncStorage = require('@react-native-async-storage/async-storage');
  const card = (tree: ReactTestRenderer) =>
    tree.root.findAll((n) => n.props.testID === 'pattern-card' && n.props.onPress)[0];

  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('sits under the album card, defaults to stripes N-S, and opens the planner', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    const tree = await renderLawn();
    const c = card(tree);
    expect(c.props.accessibilityLabel).toBe('Pattern planner, next: stripes N-S');
    expect(json(tree)).toContain('"NEXT MOW"');
    expect(json(tree)).toContain('"Stripes - N-S"');
    expect(json(tree)).toContain('"Plan it before you cut."');
    const order = tree.root
      .findAll((n) => typeof n.type === 'string' && typeof n.props.testID === 'string')
      .map((n) => n.props.testID)
      .filter((id) => id === 'lawn-album-card' || id === 'pattern-card' || id === 'zone-card-z1');
    expect([...new Set(order)].slice(0, 2)).toEqual(['lawn-album-card', 'pattern-card']);
    await act(async () => c.props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('PatternPlanner');
  });

  it('shows the saved plan, drawn with the pattern', async () => {
    await AsyncStorage.setItem(
      '@yardwork/pattern_plan',
      JSON.stringify({ version: 1, plan: { kind: 'diamonds', heading: 90 } }),
    );
    propertyRepository.getOrCreateDefault.mockResolvedValue(property(TWO_ZONES));
    const tree = await renderLawn();
    expect(json(tree)).toContain('"Diamonds - E-W"');
    expect(json(tree)).toContain('"Your pick."');
    const art = tree.root.findAllByType(LawnArt).find((n) => n.props.pattern);
    expect(art?.props.pattern).toEqual({ kind: 'diamonds', heading: 90 });
    expect(art?.props.height).toBe(120);
  });

  it('is hidden when no zone can be drawn', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(
      property([zone({ id: 'z1', name: 'Front', vertices: [[0, 0]] as Position[] })]),
    );
    const tree = await renderLawn();
    expect(card(tree)).toBeUndefined();
  });
});
