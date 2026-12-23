import { Alert } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import MowEditScreen from './MowEditScreen';
import { formatDateField, formatTimeField } from './datetimeField';
import type { Mow } from './models';
import type { Weather } from '../weather/WeatherService';
import type { Activity } from '../activity/ActivityService';

// The Yard Report sync reads the log and the notification service; covered by its own tests.
jest.mock('../report/syncReportFromLog', () => ({ syncReportFromLog: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));

jest.mock('./asyncStorageRepositories', () => ({
  mowRepository: { getMowById: jest.fn(), update: jest.fn(), delete: jest.fn() },
  propertyRepository: { getById: jest.fn() },
}));

// ZonePicker is exercised in its own test; mock it to a prop-carrying host so
// we can read what it was seeded with (selectedIds) and drive onToggle.
jest.mock('./ZonePicker', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => require('react').createElement('ZonePicker', props),
}));

// Native picker → a findable host element that just carries its props (onChange,
// value, testID), so tests can drive onChange directly.
jest.mock('@react-native-community/datetimepicker', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const React = require('react');
  return {
    __esModule: true,
    default: (props: Record<string, unknown>) => React.createElement('DateTimePicker', props),
  };
});

// PhotoSlots is exercised in its own test; mock it to a prop-carrying host
// element so we can read what it was seeded with and drive onChange.
jest.mock('./PhotoSlots', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => require('react').createElement('PhotoSlots', props),
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { mowRepository, propertyRepository } = require('./asyncStorageRepositories');

const navigation = {
  setOptions: jest.fn(),
  goBack: jest.fn(),
  navigate: jest.fn(),
  pop: jest.fn(),
};

function mow(overrides: Partial<Mow> = {}): Mow {
  const startedAt = Date.parse('2026-07-20T10:00:00Z');
  return {
    id: 'mow-1',
    propertyId: 'prop-1',
    startedAt,
    endedAt: startedAt + 2400 * 1000,
    durationSeconds: 2400,
    ...overrides,
  };
}

async function renderDetail(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <MowEditScreen
        navigation={navigation as never}
        route={{ params: { mowId: 'mow-1' } } as never}
      />,
    );
  });
  return tree;
}

function checked(tree: ReactTestRenderer, label: string): boolean {
  return tree.root.findByProps({ accessibilityLabel: label }).props.accessibilityState.checked;
}

beforeEach(() => {
  jest.clearAllMocks();
  mowRepository.update.mockResolvedValue(undefined);
  // Default: a single-zone lawn → no zone selector (existing tests unaffected).
  propertyRepository.getById.mockResolvedValue({
    id: 'prop-1',
    zones: [{ id: 'lawn', name: 'Lawn' }],
  });
});

describe('MowEditScreen — tool picker wiring', () => {
  it("seeds the picker from the mow's own toolTypes", async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ toolTypes: ['mower', 'edger'] }));

    const tree = await renderDetail();
    expect(checked(tree, 'Mow')).toBe(true);
    expect(checked(tree, 'Edge')).toBe(true);
    expect(checked(tree, 'Trim')).toBe(false);
    expect(checked(tree, 'Blow')).toBe(false);
  });

  it('produces no patch when the selection is unchanged', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ toolTypes: ['mower'] }));

    const tree = await renderDetail();
    await act(async () => {
      tree.root.findByProps({ label: 'Save changes' }).props.onPress();
    });

    // Nothing changed → no write, just navigate back.
    expect(mowRepository.update).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalled();
  });
});

describe('MowEditScreen — zone coverage wiring', () => {
  const TWO_ZONES = {
    id: 'prop-1',
    zones: [
      { id: 'z1', name: 'Front' },
      { id: 'z2', name: 'Back' },
    ],
  };
  async function saveChanges(tree: ReactTestRenderer): Promise<void> {
    await act(async () => {
      tree.root.findByProps({ label: 'Save changes' }).props.onPress();
    });
  }
  const zonePicker = (tree: ReactTestRenderer) => tree.root.findByType('ZonePicker' as never);

  it('does not render the selector for a single-zone lawn', async () => {
    propertyRepository.getById.mockResolvedValue({
      id: 'prop-1',
      zones: [{ id: 'z1', name: 'Front' }],
    });
    mowRepository.getMowById.mockResolvedValue(mow());
    const tree = await renderDetail();
    expect(tree.root.findAllByType('ZonePicker' as never)).toHaveLength(0);
  });

  it('seeds all zones for a whole-lawn mow (absent zoneIds)', async () => {
    propertyRepository.getById.mockResolvedValue(TWO_ZONES);
    mowRepository.getMowById.mockResolvedValue(mow({ zoneIds: undefined }));
    const tree = await renderDetail();
    expect(zonePicker(tree).props.selectedIds).toEqual(['z1', 'z2']);
  });

  it('seeds the stored subset for a partial mow', async () => {
    propertyRepository.getById.mockResolvedValue(TWO_ZONES);
    mowRepository.getMowById.mockResolvedValue(mow({ zoneIds: ['z2'] }));
    const tree = await renderDetail();
    expect(zonePicker(tree).props.selectedIds).toEqual(['z2']);
  });

  it('writes the collapsed selection only after the user interacts', async () => {
    propertyRepository.getById.mockResolvedValue(TWO_ZONES);
    mowRepository.getMowById.mockResolvedValue(mow({ zoneIds: undefined })); // all selected
    const tree = await renderDetail();
    act(() => zonePicker(tree).props.onToggle('z1')); // deselect z1 → subset [z2]
    await saveChanges(tree);
    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', { zoneIds: ['z2'] });
    expect(jest.requireMock('../report/syncReportFromLog').syncReportFromLog).toHaveBeenCalled();
  });

  it('collapses an all-zones selection back to absent (undefined) in the patch', async () => {
    propertyRepository.getById.mockResolvedValue(TWO_ZONES);
    mowRepository.getMowById.mockResolvedValue(mow({ zoneIds: ['z1'] })); // partial
    const tree = await renderDetail();
    act(() => zonePicker(tree).props.onToggle('z2')); // now z1+z2 = all
    await saveChanges(tree);
    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', { zoneIds: undefined });
  });

  // The amendment: a mow referencing a since-deleted zone, edited on an unrelated
  // field with the picker UNtouched, must leave zoneIds byte-identical. The
  // tolerant seed drops the deleted ref, so a seeded-vs-stored diff would wrongly
  // rewrite it — the dirty flag prevents that. Tolerance is read-time only.
  it('never rewrites zoneIds when the picker is untouched (deleted-zone reference preserved)', async () => {
    propertyRepository.getById.mockResolvedValue(TWO_ZONES);
    // Stored zoneIds reference 'gone', a zone no longer in the property.
    mowRepository.getMowById.mockResolvedValue(mow({ zoneIds: ['z1', 'gone'] }));
    const tree = await renderDetail();
    // Edit an UNRELATED field; do NOT touch the zone picker.
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Mow notes' }).props.onChangeText('unrelated');
    });
    await saveChanges(tree);

    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', { notes: 'unrelated' });
    // zoneIds is NOT in the patch → stored value (incl. the 'gone' ref) untouched.
    expect(mowRepository.update.mock.calls[0][1]).not.toHaveProperty('zoneIds');
  });
});

describe('MowEditScreen — before/after photo wiring', () => {
  async function saveChanges(tree: ReactTestRenderer): Promise<void> {
    await act(async () => {
      tree.root.findByProps({ label: 'Save changes' }).props.onPress();
    });
  }
  function setPhoto(
    tree: ReactTestRenderer,
    slot: 'before' | 'after',
    uri: string | undefined,
  ): void {
    act(() => {
      tree.root.findByType('PhotoSlots' as never).props.onChange(slot, uri);
    });
  }
  function patch(): Record<string, unknown> {
    return mowRepository.update.mock.calls[0][1];
  }

  it("seeds the slots from the mow's stored URIs", async () => {
    mowRepository.getMowById.mockResolvedValue(
      mow({ beforePhotoUri: 'file:///app/b.jpg', afterPhotoUri: 'file:///app/a.jpg' }),
    );
    const tree = await renderDetail();
    const slots = tree.root.findByType('PhotoSlots' as never);
    expect(slots.props.before).toBe('file:///app/b.jpg');
    expect(slots.props.after).toBe('file:///app/a.jpg');
  });

  it('sends a replacing temp URI in the patch', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ beforePhotoUri: 'file:///app/b.jpg' }));
    const tree = await renderDetail();
    setPhoto(tree, 'before', 'file:///tmp/new.jpg');
    await saveChanges(tree);
    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', {
      beforePhotoUri: 'file:///tmp/new.jpg',
    });
  });

  it('sends an explicit undefined to clear a slot', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ beforePhotoUri: 'file:///app/b.jpg' }));
    const tree = await renderDetail();
    setPhoto(tree, 'before', undefined);
    await saveChanges(tree);
    expect('beforePhotoUri' in patch()).toBe(true);
    expect(patch().beforePhotoUri).toBeUndefined();
  });

  it('omits photo keys when the slots are untouched', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ beforePhotoUri: 'file:///app/b.jpg' }));
    const tree = await renderDetail();
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Mow notes' }).props.onChangeText('nice');
    });
    await saveChanges(tree);
    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', { notes: 'nice' });
    expect(patch()).not.toHaveProperty('beforePhotoUri');
    expect(patch()).not.toHaveProperty('afterPhotoUri');
  });
});

describe('MowEditScreen — clippings bags wiring', () => {
  async function saveChanges(tree: ReactTestRenderer): Promise<void> {
    await act(async () => {
      tree.root.findByProps({ label: 'Save changes' }).props.onPress();
    });
  }
  async function press(tree: ReactTestRenderer, label: string): Promise<void> {
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: label }).props.onPress();
    });
  }

  it("seeds the field from the mow's own clippingBags", async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ clippingBags: 3 }));

    const tree = await renderDetail();
    // The set state (stepper) is shown, labelled with the stored count.
    expect(tree.root.findByProps({ accessibilityLabel: 'Clippings bags 3 bags' })).toBeTruthy();
  });

  it('shows the Add bags affordance for a mow with no bags', async () => {
    mowRepository.getMowById.mockResolvedValue(mow());

    const tree = await renderDetail();
    expect(tree.root.findByProps({ accessibilityLabel: 'Add clippings bags' })).toBeTruthy();
  });

  it('sends the changed count in the patch', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ clippingBags: 3 }));

    const tree = await renderDetail();
    await press(tree, 'Increase clippings bags'); // 3 → 4
    await saveChanges(tree);

    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', { clippingBags: 4 });
  });

  it('adds a count to a mow that had none (Add bags → default 1)', async () => {
    mowRepository.getMowById.mockResolvedValue(mow());

    const tree = await renderDetail();
    await press(tree, 'Add clippings bags'); // seeds default 1
    await saveChanges(tree);

    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', { clippingBags: 1 });
  });

  it('clears the count with an explicit undefined in the patch', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ clippingBags: 3 }));

    const tree = await renderDetail();
    await press(tree, 'Clear clippings bags');
    await saveChanges(tree);

    const patch = mowRepository.update.mock.calls[0][1];
    expect('clippingBags' in patch).toBe(true);
    expect(patch.clippingBags).toBeUndefined();
  });

  it('omits clippingBags from the patch when it is untouched', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ clippingBags: 3 }));

    const tree = await renderDetail();
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Mow notes' }).props.onChangeText('nice');
    });
    await saveChanges(tree);

    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', { notes: 'nice' });
    expect(mowRepository.update.mock.calls[0][1]).not.toHaveProperty('clippingBags');
  });
});

const WEATHER: Weather = {
  tempF: 94,
  condition: 'Clear',
  humidity: 40,
  capturedAt: '2026-08-10T15:00:00.000Z',
};

describe('MowEditScreen - weather is capture-only', () => {
  it('does not show weather on the form, and an edit patch never carries it', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ weather: WEATHER }));

    const tree = await renderDetail();
    expect(JSON.stringify(tree.toJSON())).not.toContain('94F');

    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Mow notes' }).props.onChangeText('nice');
    });
    await act(async () => {
      tree.root.findByProps({ label: 'Save changes' }).props.onPress();
    });

    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', { notes: 'nice' });
    expect(mowRepository.update.mock.calls[0][1]).not.toHaveProperty('weather');
  });
});

const ACTIVITY: Activity = {
  steps: 4213,
  distanceMi: 1.87,
  source: 'Apple Watch',
  capturedAt: '2026-08-10T15:00:00.000Z',
};

describe('MowEditScreen - activity is capture-only', () => {
  it('does not show activity on the form, and an edit patch never carries it', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ activity: ACTIVITY }));

    const tree = await renderDetail();
    expect(JSON.stringify(tree.toJSON())).not.toContain('4,213');

    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Mow notes' }).props.onChangeText('nice');
    });
    await act(async () => {
      tree.root.findByProps({ label: 'Save changes' }).props.onPress();
    });

    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', { notes: 'nice' });
    expect(mowRepository.update.mock.calls[0][1]).not.toHaveProperty('activity');
  });
});

describe('MowEditScreen — native datetime picker', () => {
  async function firePicker(
    tree: ReactTestRenderer,
    testID: string,
    selected: Date,
  ): Promise<void> {
    await act(async () => {
      tree.root.findByProps({ testID }).props.onValueChange({ type: 'set' }, selected);
    });
  }

  async function saveChanges(tree: ReactTestRenderer): Promise<void> {
    await act(async () => {
      tree.root.findByProps({ label: 'Save changes' }).props.onPress();
    });
  }

  it('picking a date stores the byte-identical YYYY-MM-DD format', async () => {
    // Local-time construction so the round-trip is timezone-independent.
    const startedAt = new Date(2026, 6, 20, 10, 0).getTime(); // Jul 20 2026 10:00 local
    mowRepository.getMowById.mockResolvedValue(mow({ startedAt }));

    const tree = await renderDetail();
    await firePicker(tree, 'mow-date-picker', new Date(2026, 0, 15, 8, 45)); // Jan 15
    await saveChanges(tree);

    // New date, original time preserved — exactly what the text field produced.
    const expected = new Date(2026, 0, 15, 10, 0).getTime();
    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', { startedAt: expected });
    const stored = mowRepository.update.mock.calls[0][1].startedAt;
    expect(formatDateField(stored)).toBe('2026-01-15');
    expect(formatTimeField(stored)).toBe('10:00');
  });

  it('picking a time stores the byte-identical HH:MM format', async () => {
    const startedAt = new Date(2026, 6, 20, 10, 0).getTime();
    mowRepository.getMowById.mockResolvedValue(mow({ startedAt }));

    const tree = await renderDetail();
    await firePicker(tree, 'mow-time-picker', new Date(2026, 6, 20, 6, 5)); // 06:05
    await saveChanges(tree);

    const expected = new Date(2026, 6, 20, 6, 5).getTime();
    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', { startedAt: expected });
    const stored = mowRepository.update.mock.calls[0][1].startedAt;
    expect(formatTimeField(stored)).toBe('06:05');
    expect(formatDateField(stored)).toBe('2026-07-20');
  });

  it('a date edit leaves weather and activity provenance intact', async () => {
    const startedAt = new Date(2026, 6, 20, 10, 0).getTime();
    mowRepository.getMowById.mockResolvedValue(
      mow({ startedAt, weather: WEATHER, activity: ACTIVITY }),
    );

    const tree = await renderDetail();
    await firePicker(tree, 'mow-date-picker', new Date(2026, 0, 15, 8, 45));
    await saveChanges(tree);

    const patch = mowRepository.update.mock.calls[0][1];
    expect(patch).toHaveProperty('startedAt');
    expect(patch).not.toHaveProperty('weather');
    expect(patch).not.toHaveProperty('activity');
  });
});

describe('MowEditScreen — short-mow guard does not apply to edits', () => {
  it('saves a 30-second edit with no confirmation dialog', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const startedAt = Date.parse('2026-07-20T10:00:00Z');
    mowRepository.getMowById.mockResolvedValue(
      mow({ startedAt, endedAt: startedAt + 30 * 1000, durationSeconds: 30 }),
    );

    const tree = await renderDetail();
    // Touch the notes so the save produces a real patch.
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Mow notes' }).props.onChangeText('great');
    });
    await act(async () => {
      tree.root.findByProps({ label: 'Save changes' }).props.onPress();
    });

    // The sub-floor duration must not trigger the timer-flow confirmation.
    expect(alert).not.toHaveBeenCalled();
    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', { notes: 'great' });
    alert.mockRestore();
  });
});

describe('MowEditScreen - job and leaf methods', () => {
  const chip = (tree: ReactTestRenderer, accessibilityLabel: string) =>
    // The pressable itself (it carries the state), not the Chip wrapping it.
    tree.root.find(
      (n) =>
        n.props.accessibilityLabel === accessibilityLabel &&
        n.props.accessibilityState !== undefined,
    );
  async function press(tree: ReactTestRenderer, accessibilityLabel: string): Promise<void> {
    await act(async () => {
      chip(tree, accessibilityLabel).props.onPress();
    });
  }
  async function saveChanges(tree: ReactTestRenderer): Promise<void> {
    await act(async () => {
      tree.root.findByProps({ label: 'Save changes' }).props.onPress();
    });
  }
  const json = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());
  afterEach(() => {
    const alert = Alert.alert as jest.Mock & { mockRestore?: () => void };
    alert.mockRestore?.();
  });

  it('a mow opens on Mow with its height of cut and tools rows', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ toolTypes: ['mower'] }));
    const tree = await renderDetail();

    expect(chip(tree, 'Job: Mow').props.accessibilityState.selected).toBe(true);
    expect(checked(tree, 'Mow')).toBe(true); // the tool chip, distinct from the job chip
    expect(json(tree)).not.toContain('Mulching mower');
  });

  it('a leaf cleanup opens on Leaf cleanup with its methods, and no height of cut or tools', async () => {
    mowRepository.getMowById.mockResolvedValue(
      mow({ job: 'leaf_cleanup', leafMethods: ['blower'] }),
    );
    const tree = await renderDetail();

    expect(chip(tree, 'Job: Leaf cleanup').props.accessibilityState.selected).toBe(true);
    expect(checked(tree, 'Blower')).toBe(true);
    expect(checked(tree, 'Sweeper')).toBe(false);
    expect(json(tree)).toContain('Leaf bags');
    expect(json(tree)).not.toContain('Height of cut');
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Trim' })).toHaveLength(0);
  });

  it('names the session by its job in the delete action, the confirm, and the labels', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mowRepository.getMowById.mockResolvedValue(mow({ job: 'leaf_cleanup' }));
    const tree = await renderDetail();

    expect(json(tree)).toContain('Delete leaf cleanup');
    expect(
      tree.root.findAllByProps({ accessibilityLabel: 'Leaf cleanup notes' }).length,
    ).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Mow notes' })).toHaveLength(0);
    // The nearest pressable ancestor of the delete label.
    const del = tree.root.findAll(
      (n) =>
        typeof n.props.onPress === 'function' &&
        n.findAll(
          (c) => (c.type as unknown) === 'Text' && c.props.children === 'Delete leaf cleanup',
        ).length > 0,
    );
    await act(async () => {
      del[del.length - 1].props.onPress();
    });
    expect((Alert.alert as jest.Mock).mock.calls[0][0]).toBe('Delete this leaf cleanup?');
    (Alert.alert as jest.Mock).mockRestore();
  });

  it('an untouched leaf cleanup produces no patch', async () => {
    mowRepository.getMowById.mockResolvedValue(
      mow({ job: 'leaf_cleanup', leafMethods: ['blower', 'sweeper'] }), // stored out of order
    );
    const tree = await renderDetail();
    await saveChanges(tree);

    expect(mowRepository.update).not.toHaveBeenCalled();
  });

  it('relabels a mow as a leaf cleanup: confirms, then sends the job and methods only', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mowRepository.getMowById.mockResolvedValue(mow({ hocInches: 2.5, toolTypes: ['mower'] }));
    const tree = await renderDetail();
    await press(tree, 'Job: Leaf cleanup');
    await press(tree, 'Sweeper');
    await saveChanges(tree);

    // Height of cut and tools would be lost: ask first, nothing written yet.
    expect(mowRepository.update).not.toHaveBeenCalled();
    const [title, body, buttons] = (Alert.alert as jest.Mock).mock.calls.at(-1);
    expect(title).toBe('Change to leaf cleanup?');
    expect(body).toBe('This removes the height of cut and tools saved on this mow.');
    expect(buttons.map((b: { text: string }) => b.text)).toEqual(['Keep as mow', 'Change']);

    await act(async () => {
      buttons[1].onPress();
    });
    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', {
      job: 'leaf_cleanup',
      leafMethods: ['sweeper'],
    });
  });

  it('a failed write after Change alerts and leaves the form usable', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mowRepository.getMowById.mockResolvedValue(mow({ toolTypes: ['mower'] }));
    mowRepository.update.mockRejectedValueOnce(new Error('disk full'));
    const tree = await renderDetail();
    await press(tree, 'Job: Leaf cleanup');
    await saveChanges(tree);
    const [, , buttons] = (Alert.alert as jest.Mock).mock.calls.at(-1);
    await act(async () => {
      buttons[1].onPress();
    });
    expect((Alert.alert as jest.Mock).mock.calls.at(-1)[0]).toBe("Couldn't save changes");
    expect(navigation.goBack).not.toHaveBeenCalled();
    const save = tree.root.findByProps({ label: 'Save changes' });
    expect(save.props.disabled).toBeFalsy();
  });

  it('Keep as mow writes nothing and leaves the form open', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mowRepository.getMowById.mockResolvedValue(mow({ hocInches: 2.5 }));
    const tree = await renderDetail();
    await press(tree, 'Job: Leaf cleanup');
    await saveChanges(tree);

    const [, , buttons] = (Alert.alert as jest.Mock).mock.calls.at(-1);
    expect(buttons[0]).toMatchObject({ text: 'Keep as mow', style: 'cancel' });
    expect(buttons[0].onPress).toBeUndefined();
    expect(mowRepository.update).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(tree.root.findByProps({ label: 'Save changes' }).props.disabled).toBeFalsy();
  });

  it('a mow with no height of cut or tools changes to a leaf cleanup with no confirm', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mowRepository.getMowById.mockResolvedValue(mow());
    const tree = await renderDetail();
    await press(tree, 'Job: Leaf cleanup');
    await saveChanges(tree);

    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', { job: 'leaf_cleanup' });
  });

  it('relabels a leaf cleanup as a mow: sends only the job', async () => {
    mowRepository.getMowById.mockResolvedValue(
      mow({ job: 'leaf_cleanup', leafMethods: ['blower'] }),
    );
    const tree = await renderDetail();
    await press(tree, 'Job: Mow');
    await saveChanges(tree);

    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', { job: 'mow' });
  });

  it('changes only the methods of a leaf cleanup', async () => {
    mowRepository.getMowById.mockResolvedValue(
      mow({ job: 'leaf_cleanup', leafMethods: ['blower'] }),
    );
    const tree = await renderDetail();
    await press(tree, 'Mulching mower');
    await saveChanges(tree);

    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', {
      leafMethods: ['blower', 'mulching_mower'],
    });
  });

  it('there and back again is no edit', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ hocInches: 2.5, toolTypes: ['mower'] }));
    const tree = await renderDetail();
    await press(tree, 'Job: Leaf cleanup');
    await press(tree, 'Blower');
    await press(tree, 'Job: Mow');
    await saveChanges(tree);

    expect(mowRepository.update).not.toHaveBeenCalled();
  });

  it('reads a malformed stored job as a mow', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ job: 'leaves' as never }));
    const tree = await renderDetail();

    expect(chip(tree, 'Job: Mow').props.accessibilityState.selected).toBe(true);
    await saveChanges(tree);
    expect(mowRepository.update).not.toHaveBeenCalled();
  });
});

describe('MowEditScreen - redesign', () => {
  const json = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());

  it('titles the screen by the job being edited', async () => {
    mowRepository.getMowById.mockResolvedValue(mow());
    await renderDetail();
    expect(navigation.setOptions).toHaveBeenLastCalledWith({ title: 'Edit mow' });

    jest.clearAllMocks();
    mowRepository.getMowById.mockResolvedValue(mow({ job: 'leaf_cleanup' }));
    await renderDetail();
    expect(navigation.setOptions).toHaveBeenLastCalledWith({ title: 'Edit leaf cleanup' });
  });

  it('labels its rows plainly, with no "(optional)" and ASCII-only copy', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ toolTypes: ['mower'] }));
    const tree = await renderDetail();
    const text = json(tree);

    for (const label of [
      'WHEN',
      'Date',
      'Start time',
      'Duration',
      'Job',
      'OPTIONAL DETAILS',
      'Tools',
      'Notes',
    ]) {
      expect(text).toContain(`"${label}"`);
    }
    expect(text).not.toContain('(optional)');
    // eslint-disable-next-line no-control-regex
    expect(text).not.toMatch(/[^\x00-\x7F]/);
  });

  it('keeps the form open and alerts when the save fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mowRepository.getMowById.mockResolvedValue(mow());
    mowRepository.update.mockRejectedValue(new Error('disk full'));
    const tree = await renderDetail();
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Mow notes' }).props.onChangeText('x');
    });
    await act(async () => {
      tree.root.findByProps({ label: 'Save changes' }).props.onPress();
    });

    expect(alert).toHaveBeenCalledWith("Couldn't save changes", expect.any(String));
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(tree.root.findByProps({ label: 'Save changes' }).props.disabled).toBe(false);
    alert.mockRestore();
  });

  it('a confirmed delete removes the session and leaves both the form and the read view', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mowRepository.getMowById.mockResolvedValue(mow());
    mowRepository.delete.mockResolvedValue(undefined);
    const tree = await renderDetail();
    const del = tree.root.findAll(
      (n) =>
        typeof n.props.onPress === 'function' &&
        n.findAll((c) => (c.type as unknown) === 'Text' && c.props.children === 'Delete mow')
          .length > 0,
    );
    await act(async () => {
      del[del.length - 1].props.onPress();
    });
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => Promise<void> }[];
    await act(async () => {
      await buttons.find((b) => b.text === 'Delete')?.onPress?.();
    });

    expect(mowRepository.delete).toHaveBeenCalledWith('mow-1');
    expect(jest.requireMock('../report/syncReportFromLog').syncReportFromLog).toHaveBeenCalled();
    expect(navigation.pop).toHaveBeenCalledWith(2);
    alert.mockRestore();
  });

  it('shows the error state when the read fails, and Retry reads again', async () => {
    mowRepository.getMowById.mockRejectedValueOnce(new Error('read failed'));
    const tree = await renderDetail();
    expect(json(tree)).toContain("Couldn't load");

    mowRepository.getMowById.mockResolvedValue(mow());
    await act(async () => {
      tree.root.findByProps({ label: 'Retry' }).props.onPress();
    });
    expect(tree.root.findByProps({ label: 'Save changes' })).toBeTruthy();
  });

  it('says so when the session is gone', async () => {
    mowRepository.getMowById.mockResolvedValue(null);
    const tree = await renderDetail();
    expect(json(tree)).toContain('This mow is no longer in your log.');
  });
});

describe('MowEditScreen - pre-emergent', () => {
  const chip = (tree: ReactTestRenderer, accessibilityLabel: string) =>
    tree.root.find(
      (n) =>
        n.props.accessibilityLabel === accessibilityLabel &&
        n.props.accessibilityState !== undefined,
    );
  async function press(tree: ReactTestRenderer, accessibilityLabel: string): Promise<void> {
    await act(async () => {
      chip(tree, accessibilityLabel).props.onPress();
    });
  }
  async function saveChanges(tree: ReactTestRenderer): Promise<void> {
    await act(async () => {
      tree.root.findByProps({ label: 'Save changes' }).props.onPress();
    });
  }
  async function type(tree: ReactTestRenderer, label: string, value: string): Promise<void> {
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: label }).props.onChangeText(value);
    });
  }
  const json = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());
  const PRE = () =>
    mow({
      job: 'pre_emergent',
      preEmergent: {
        product: 'Prodiamine',
        rate: { value: 0.37, unit: 'oz_per_k' },
        wateredIn: true,
      },
    });
  beforeEach(() => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });
  afterEach(() => {
    (Alert.alert as jest.Mock & { mockRestore?: () => void }).mockRestore?.();
  });

  it('opens on Pre-emergent with its details filled in, and no HOC, bags, or tools', async () => {
    mowRepository.getMowById.mockResolvedValue(PRE());
    const tree = await renderDetail();
    expect(chip(tree, 'Job: Pre-emergent').props.accessibilityState.selected).toBe(true);
    expect(tree.root.findByProps({ accessibilityLabel: 'Product' }).props.value).toBe('Prodiamine');
    expect(tree.root.findByProps({ accessibilityLabel: 'Rate' }).props.value).toBe('0.37');
    expect(tree.root.findByProps({ label: 'oz' }).props.selected).toBe(true);
    for (const gone of ['Height of cut', 'Tools', 'Add bags']) {
      expect(json(tree)).not.toContain(`"${gone}"`);
    }
    expect(navigation.setOptions).toHaveBeenLastCalledWith({ title: 'Edit pre-emergent' });
  });

  it('an untouched pre-emergent produces no patch', async () => {
    mowRepository.getMowById.mockResolvedValue(PRE());
    const tree = await renderDetail();
    await saveChanges(tree);
    expect(mowRepository.update).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('sends the changed details whole', async () => {
    mowRepository.getMowById.mockResolvedValue(PRE());
    const tree = await renderDetail();
    await type(tree, 'Rate', '0.5');
    await saveChanges(tree);
    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', {
      preEmergent: {
        product: 'Prodiamine',
        rate: { value: 0.5, unit: 'oz_per_k' },
        wateredIn: true,
      },
    });
  });

  it('a bad rate blocks Save', async () => {
    mowRepository.getMowById.mockResolvedValue(PRE());
    const tree = await renderDetail();
    await type(tree, 'Rate', 'abc');
    expect(json(tree)).toContain('Enter a rate like 0.37');
    expect(tree.root.findByProps({ label: 'Save changes' }).props.disabled).toBe(true);
    await saveChanges(tree);
    expect(mowRepository.update).not.toHaveBeenCalled();
  });

  it('leaving a pre-emergent with details asks first, in the spec copy', async () => {
    mowRepository.getMowById.mockResolvedValue(PRE());
    const tree = await renderDetail();
    await press(tree, 'Job: Mow');
    await saveChanges(tree);
    expect(mowRepository.update).not.toHaveBeenCalled();
    const [title, body, buttons] = (Alert.alert as jest.Mock).mock.calls.at(-1);
    expect(title).toBe('Change job?');
    expect(body).toBe('This drops the product, rate, and watered in from this session.');
    expect(buttons.map((b: { text: string }) => b.text)).toEqual(['Cancel', 'Change']);
    await act(async () => {
      buttons[1].onPress();
    });
    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', { job: 'mow' });
  });

  it('a pre-emergent with no details changes job with no confirm', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ job: 'pre_emergent' }));
    const tree = await renderDetail();
    await press(tree, 'Job: Leaf cleanup');
    await saveChanges(tree);
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mowRepository.update).toHaveBeenCalledWith('mow-1', { job: 'leaf_cleanup' });
  });

  it('a mow with a HOC and bags becoming a pre-emergent names both', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ hocInches: 2.5, clippingBags: 2 }));
    const tree = await renderDetail();
    await press(tree, 'Job: Pre-emergent');
    await type(tree, 'Product', 'Barricade');
    await saveChanges(tree);
    const [title, body, buttons] = (Alert.alert as jest.Mock).mock.calls.at(-1);
    expect(title).toBe('Change to pre-emergent?');
    expect(body).toBe('This removes the height of cut, tools, and bag count saved on this mow.');
    expect(buttons[0].text).toBe('Keep as mow');
    await act(async () => {
      buttons[1].onPress();
    });
    expect(mowRepository.update).toHaveBeenCalledWith(
      'mow-1',
      expect.objectContaining({ job: 'pre_emergent', preEmergent: { product: 'Barricade' } }),
    );
  });

  it('a leaf cleanup with bags becoming a pre-emergent names the bags', async () => {
    mowRepository.getMowById.mockResolvedValue(mow({ job: 'leaf_cleanup', clippingBags: 4 }));
    const tree = await renderDetail();
    await press(tree, 'Job: Pre-emergent');
    await saveChanges(tree);
    const [title, body, buttons] = (Alert.alert as jest.Mock).mock.calls.at(-1);
    expect(title).toBe('Change to pre-emergent?');
    expect(body).toBe('This removes the bag count saved on this leaf cleanup.');
    expect(buttons[0].text).toBe('Keep as leaf cleanup');
  });
});
