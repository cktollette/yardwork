import { Alert } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import SaveMowScreen from './SaveMowScreen';
import type { DraftMow } from './timer';

// The Yard Report sync reads the log and the notification service; covered by its own tests.
jest.mock('../report/syncReportFromLog', () => ({ syncReportFromLog: jest.fn() }));
jest.mock('./asyncStorageRepositories', () => ({
  mowRepository: {
    listMows: jest.fn(),
    saveMow: jest.fn(),
    releaseStagedPhoto: jest.fn(async () => undefined),
  },
  propertyRepository: { getOrCreateDefault: jest.fn() },
}));

// Pushed screen with a native header; it only needs the bottom inset.
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));

// Weather + activity capture are fire-and-forget; mock them so we can assert
// the save never awaits either (and never touches HealthKit / network / the
// repository from this screen).
jest.mock('../weather/captureWeatherForMow', () => ({
  captureWeatherForMow: jest.fn(),
  MAX_CAPTURE_AGE_MS: 30 * 60 * 1000,
}));
jest.mock('../activity/captureActivityForMow', () => ({ captureActivityForMow: jest.fn() }));
// Analytics is a no-op under test; mock the binding to assert what the save
// reports (the real builder runs, so the event's contents are checked too).
jest.mock('../analytics', () => ({
  analytics: { track: jest.fn() },
  mowSavedEvent: jest.requireActual('../analytics/events').mowSavedEvent,
}));

// PhotoSlots is exercised in its own test; here mock it to a prop-carrying host
// element so we can drive onChange and assert what the save payload includes.
jest.mock('./PhotoSlots', () => ({
  __esModule: true,
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  default: (props: Record<string, unknown>) => require('react').createElement('PhotoSlots', props),
}));
// ZonePicker → prop-carrying host so we can drive onToggle / read selectedIds.
jest.mock('./ZonePicker', () => ({
  __esModule: true,
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  default: (props: Record<string, unknown>) => require('react').createElement('ZonePicker', props),
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { mowRepository, propertyRepository } = require('./asyncStorageRepositories');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { captureWeatherForMow } = require('../weather/captureWeatherForMow');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { captureActivityForMow } = require('../activity/captureActivityForMow');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { analytics } = require('../analytics');

const navigation = {
  navigate: jest.fn(),
  popTo: jest.fn(),
  replace: jest.fn(),
  goBack: jest.fn(),
};

const STARTED_AT = Date.parse('2026-07-20T10:00:00Z');

function draft(durationSeconds: number): DraftMow {
  return {
    startedAt: STARTED_AT,
    endedAt: STARTED_AT + durationSeconds * 1000,
    durationSeconds,
  };
}

async function renderSave(durationSeconds: number): Promise<ReactTestRenderer> {
  return renderSaveWith(draft(durationSeconds));
}

async function renderSaveWith(d: DraftMow): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <SaveMowScreen navigation={navigation as never} route={{ params: { draft: d } } as never} />,
    );
  });
  return tree;
}

async function pressSave(tree: ReactTestRenderer): Promise<void> {
  await act(async () => {
    tree.root.findByProps({ label: 'Save mow' }).props.onPress();
  });
}

/** Invoke the onPress of an Alert button by its text, from the latest alert. */
async function pressAlertButton(text: string): Promise<void> {
  const spy = Alert.alert as jest.Mock;
  const buttons = spy.mock.calls[spy.mock.calls.length - 1][2] as Array<{
    text: string;
    onPress?: () => void;
  }>;
  const button = buttons.find((b) => b.text === text);
  if (!button) throw new Error(`No alert button labelled "${text}"`);
  await act(async () => {
    button.onPress?.();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mowRepository.listMows.mockResolvedValue([]);
  // Echo the saved payload back with an id, so `saved` carries the timer window.
  mowRepository.saveMow.mockImplementation(async (input: object) => ({ ...input, id: 'mow-1' }));
  propertyRepository.getOrCreateDefault.mockResolvedValue({ id: 'prop-1', zones: [] });
  captureWeatherForMow.mockResolvedValue(undefined);
  captureActivityForMow.mockResolvedValue(undefined);
});

describe('SaveMowScreen — short-mow confirmation', () => {
  it('prompts and does not save yet when the mow is under the floor', async () => {
    const tree = await renderSave(120);
    await pressSave(tree);

    expect(Alert.alert).toHaveBeenCalled();
    expect((Alert.alert as jest.Mock).mock.calls[0][0]).toContain('That was quick');
    expect((Alert.alert as jest.Mock).mock.calls[0][0]).toContain('2m 0s');
    expect(mowRepository.saveMow).not.toHaveBeenCalled();
  });

  it('"Save anyway" persists the same payload a normal save would', async () => {
    const tree = await renderSave(120);
    await pressSave(tree);
    await pressAlertButton('Save anyway');

    expect(mowRepository.saveMow).toHaveBeenCalledTimes(1);
    // The Yard Report notification is re-synced after a save (D-120).
    expect(jest.requireMock('../report/syncReportFromLog').syncReportFromLog).toHaveBeenCalled();
    expect(mowRepository.saveMow).toHaveBeenCalledWith({
      propertyId: 'prop-1',
      startedAt: STARTED_AT,
      endedAt: STARTED_AT + 120 * 1000,
      durationSeconds: 120,
    });
  });

  it('"Discard" persists nothing and pops the screen', async () => {
    const tree = await renderSave(120);
    await pressSave(tree);
    await pressAlertButton('Discard');

    expect(mowRepository.saveMow).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('saves with no dialog at exactly the floor', async () => {
    const tree = await renderSave(180);
    await pressSave(tree);

    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mowRepository.saveMow).toHaveBeenCalledTimes(1);
    expect(mowRepository.saveMow).toHaveBeenCalledWith(
      expect.objectContaining({ durationSeconds: 180 }),
    );
  });

  it('uses the mostly-paused copy for a long, mostly-paused mow', async () => {
    const tree = await renderSaveWith({
      startedAt: STARTED_AT,
      endedAt: STARTED_AT + 1200 * 1000, // 20 min wall-clock
      durationSeconds: 150, // only 2.5 min active
    });
    await pressSave(tree);

    expect((Alert.alert as jest.Mock).mock.calls[0][0]).toBe(
      'You were paused for most of this one. Save 2 minutes of mowing?',
    );
    expect(mowRepository.saveMow).not.toHaveBeenCalled();
  });
});

describe('SaveMowScreen — clippings bags (seed-on-tap, no auto-fill)', () => {
  async function tapAddBags(tree: ReactTestRenderer): Promise<void> {
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Add clippings bags' }).props.onPress();
    });
  }

  function savedPayload(): Record<string, unknown> {
    return (mowRepository.saveMow as jest.Mock).mock.calls[0][0];
  }

  it('starts unset even when the last mow recorded bags; saving without tapping omits it', async () => {
    mowRepository.listMows.mockResolvedValue([{ id: 'm0', clippingBags: 5 }]);
    const tree = await renderSave(600);

    // The field shows the "Add bags" affordance, not a pre-filled stepper.
    expect(tree.root.findByProps({ accessibilityLabel: 'Add clippings bags' })).toBeTruthy();
    expect(
      tree.root.findAllByProps({ accessibilityLabel: 'Increase clippings bags' }),
    ).toHaveLength(0);

    await pressSave(tree);
    expect('clippingBags' in savedPayload()).toBe(false);
  });

  it('seeds the last-entered count on tap and saves it', async () => {
    mowRepository.listMows.mockResolvedValue([{ id: 'm0', clippingBags: 5 }]);
    const tree = await renderSave(600);

    await tapAddBags(tree);
    await pressSave(tree);

    expect(savedPayload()).toEqual(expect.objectContaining({ clippingBags: 5 }));
  });

  it('seeds 0 on tap when the last mow recorded 0 (a real value, not unset)', async () => {
    mowRepository.listMows.mockResolvedValue([{ id: 'm0', clippingBags: 0 }]);
    const tree = await renderSave(600);

    await tapAddBags(tree);
    await pressSave(tree);

    const payload = savedPayload();
    expect('clippingBags' in payload).toBe(true);
    expect(payload.clippingBags).toBe(0);
  });

  it('seeds the default (1) on tap when there is no history', async () => {
    mowRepository.listMows.mockResolvedValue([]);
    const tree = await renderSave(600);

    await tapAddBags(tree);
    await pressSave(tree);

    expect(savedPayload()).toEqual(expect.objectContaining({ clippingBags: 1 }));
  });
});

describe('SaveMowScreen — before/after photos', () => {
  function setPhoto(
    tree: ReactTestRenderer,
    slot: 'before' | 'after',
    uri: string | undefined,
  ): void {
    act(() => {
      tree.root.findByType('PhotoSlots' as never).props.onChange(slot, uri);
    });
  }
  function savedPayload(): Record<string, unknown> {
    return (mowRepository.saveMow as jest.Mock).mock.calls[0][0];
  }

  it('passes picked photo URIs into the save payload', async () => {
    const tree = await renderSave(600);
    setPhoto(tree, 'before', 'file:///tmp/before.jpg');
    setPhoto(tree, 'after', 'file:///tmp/after.jpg');
    await pressSave(tree);

    expect(savedPayload()).toEqual(
      expect.objectContaining({
        beforePhotoUri: 'file:///tmp/before.jpg',
        afterPhotoUri: 'file:///tmp/after.jpg',
      }),
    );
  });

  it('omits both photo keys when no photo was added', async () => {
    const tree = await renderSave(600);
    await pressSave(tree);

    const payload = savedPayload();
    expect('beforePhotoUri' in payload).toBe(false);
    expect('afterPhotoUri' in payload).toBe(false);
  });
});

describe('SaveMowScreen — zone coverage', () => {
  const TWO_ZONES = {
    id: 'prop-1',
    zones: [
      { id: 'z1', name: 'Front' },
      { id: 'z2', name: 'Back' },
    ],
  };
  const zonePicker = (tree: ReactTestRenderer) => tree.root.findByType('ZonePicker' as never);
  function savedPayload(): Record<string, unknown> {
    return (mowRepository.saveMow as jest.Mock).mock.calls[0][0];
  }

  it('shows the selector for a multi-zone lawn, all selected by default', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(TWO_ZONES);
    const tree = await renderSave(600);
    expect(zonePicker(tree).props.selectedIds).toEqual(['z1', 'z2']);
  });

  it('does not show the selector for a single-zone lawn', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue({
      id: 'prop-1',
      zones: [{ id: 'z1', name: 'Front' }],
    });
    const tree = await renderSave(600);
    expect(tree.root.findAllByType('ZonePicker' as never)).toHaveLength(0);
  });

  it('omits zoneIds when all zones are selected (whole lawn = absent)', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(TWO_ZONES);
    const tree = await renderSave(600);
    await pressSave(tree);
    expect('zoneIds' in savedPayload()).toBe(false);
  });

  it('stores the subset when the user deselects a zone', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(TWO_ZONES);
    const tree = await renderSave(600);
    act(() => zonePicker(tree).props.onToggle('z1')); // deselect z1 → [z2]
    await pressSave(tree);
    expect(savedPayload()).toEqual(expect.objectContaining({ zoneIds: ['z2'] }));
  });
});

describe('SaveMowScreen — best-effort weather capture', () => {
  it('fires capture with the saved mow id after a successful save', async () => {
    const tree = await renderSave(600);
    await pressSave(tree);

    expect(mowRepository.saveMow).toHaveBeenCalledTimes(1);
    expect(captureWeatherForMow).toHaveBeenCalledWith('mow-1');
  });

  it('completes the save without awaiting capture (zero coupling)', async () => {
    // Capture that never resolves must not stall or fail the save.
    captureWeatherForMow.mockReturnValue(new Promise(() => {}));

    const tree = await renderSave(600);
    await pressSave(tree);

    // Save still finished and navigated on, despite capture hanging forever.
    expect(navigation.replace).toHaveBeenCalledWith('MowSaved', { mowId: 'mow-1' });
  });
});

describe('SaveMowScreen — best-effort activity capture', () => {
  it('fires activity capture with the saved mow (window included) after save', async () => {
    const tree = await renderSave(600);
    await pressSave(tree);

    expect(captureActivityForMow).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'mow-1',
        startedAt: STARTED_AT,
        endedAt: STARTED_AT + 600 * 1000,
      }),
    );
  });

  it('fires weather and activity from one save without interfering', async () => {
    const tree = await renderSave(600);
    await pressSave(tree);

    expect(captureWeatherForMow).toHaveBeenCalledTimes(1);
    expect(captureActivityForMow).toHaveBeenCalledTimes(1);
  });

  it('completes the save without awaiting activity capture (zero coupling)', async () => {
    captureActivityForMow.mockReturnValue(new Promise(() => {}));

    const tree = await renderSave(600);
    await pressSave(tree);

    expect(navigation.replace).toHaveBeenCalledWith('MowSaved', { mowId: 'mow-1' });
  });
});

describe('SaveMowScreen - usage event', () => {
  it('reports one mow_saved with counts and categories only, after the save is durable', async () => {
    mowRepository.saveMow.mockImplementation(async (input: object) => ({
      ...input,
      id: 'mow-1',
      notes: 'Reel low, scalped the back corner',
      hocInches: 0.75,
      toolTypes: ['mow', 'edge'],
      beforePhotoUri: 'file:///docs/photos/before-1.jpg',
    }));
    const tree = await renderSave(600);
    await pressSave(tree);

    expect(analytics.track).toHaveBeenCalledTimes(1);
    expect(analytics.track).toHaveBeenCalledWith({
      name: 'mow_saved',
      properties: { job: 'mow', has_photo: true, tool_count: 2, has_hoc: true, has_notes: true },
    });
    const sent = JSON.stringify(analytics.track.mock.calls[0][0]);
    expect(sent).not.toContain('scalped');
    expect(sent).not.toContain('before-1');
    expect(sent).not.toContain('mow-1');
  });

  it('reports nothing when the write fails', async () => {
    mowRepository.saveMow.mockRejectedValueOnce(new Error('disk full'));
    const tree = await renderSave(600);
    await pressSave(tree);
    expect(analytics.track).not.toHaveBeenCalled();
  });
});

describe('SaveMowScreen - after a save', () => {
  it('replaces itself with Mow saved for the new mow (not the Log, no second Tabs route)', async () => {
    const tree = await renderSave(600);
    await pressSave(tree);

    expect(navigation.replace).toHaveBeenCalledTimes(1);
    expect(navigation.replace).toHaveBeenCalledWith('MowSaved', { mowId: 'mow-1' });
    expect(navigation.popTo).not.toHaveBeenCalled();
    expect(navigation.navigate).not.toHaveBeenCalled();
    // The trace-your-lawn nudge now belongs to Mow saved's Done.
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('reads Saving... (ASCII) with every input disabled while the write is in flight', async () => {
    let finish!: (mow: object) => void;
    mowRepository.saveMow.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const tree = await renderSave(600);
    await pressSave(tree);

    const saving = tree.root.findByProps({ label: 'Saving...' });
    expect(saving.props.disabled).toBe(true);
    expect(tree.root.findByProps({ label: 'Discard' }).props.disabled).toBe(true);
    expect(tree.root.findByProps({ accessibilityLabel: 'Mow notes' }).props.editable).toBe(false);
    expect(tree.root.findByProps({ accessibilityLabel: 'Add clippings bags' }).props.disabled).toBe(
      true,
    );
    expect(tree.root.findByType('PhotoSlots' as never).props.disabled).toBe(true);
    expect(navigation.replace).not.toHaveBeenCalled();

    await act(async () => finish({ id: 'mow-1' }));
    expect(navigation.replace).toHaveBeenCalledWith('MowSaved', { mowId: 'mow-1' });
  });

  it('two presses in one frame write exactly one mow', async () => {
    const tree = await renderSave(600);
    await act(async () => {
      const save = tree.root.findByProps({ label: 'Save mow' });
      save.props.onPress();
      save.props.onPress(); // same render: the disabled state has not landed yet
    });

    expect(mowRepository.saveMow).toHaveBeenCalledTimes(1);
    expect(navigation.replace).toHaveBeenCalledTimes(1);
  });

  it('a failed write releases the guard: the next Save goes through', async () => {
    mowRepository.saveMow.mockRejectedValueOnce(new Error('disk full'));
    const tree = await renderSave(600);
    await pressSave(tree);
    await pressSave(tree);

    expect(mowRepository.saveMow).toHaveBeenCalledTimes(2);
    expect(navigation.replace).toHaveBeenCalledWith('MowSaved', { mowId: 'mow-1' });
  });

  it('a failed prefill read leaves the form usable: Save writes a plain whole-lawn mow', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mowRepository.listMows.mockRejectedValue(new Error('disk'));
    propertyRepository.getOrCreateDefault.mockResolvedValue({
      id: 'prop-1',
      zones: [
        { id: 'z1', name: 'Front', areaSqFt: 100 },
        { id: 'z2', name: 'Back', areaSqFt: 100 },
      ],
    });
    const tree = await renderSave(600);

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('prefill read failed'));
    expect(tree.root.findByProps({ label: 'Save mow' }).props.disabled).toBe(false);
    expect(tree.root.findByProps({ accessibilityLabel: 'Set height of cut' })).toBeTruthy();

    await pressSave(tree);
    const payload = (mowRepository.saveMow as jest.Mock).mock.calls[0][0];
    expect('zoneIds' in payload).toBe(false);
    expect('hocInches' in payload).toBe(false);
    expect(payload).toEqual({
      propertyId: 'prop-1',
      startedAt: STARTED_AT,
      endedAt: STARTED_AT + 600 * 1000,
      durationSeconds: 600,
    });
    expect(navigation.replace).toHaveBeenCalledWith('MowSaved', { mowId: 'mow-1' });
    warn.mockRestore();
  });

  it('a failed write alerts and leaves the form open and usable', async () => {
    mowRepository.saveMow.mockRejectedValue(new Error('disk full'));
    const tree = await renderSave(600);
    await pressSave(tree);

    expect(Alert.alert).toHaveBeenCalledWith('Could not save mow', 'Please try again.');
    expect(navigation.replace).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(tree.root.findByProps({ label: 'Save mow' }).props.disabled).toBe(false);
  });
});

describe('SaveMowScreen - layout and copy', () => {
  const json = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());
  const texts = (tree: ReactTestRenderer): string[] =>
    tree.root
      .findAll((n) => (n.type as unknown) === 'Text')
      .map((n) => [n.props.children].flat().join(''));

  it('one primary Save mow and a text Discard', async () => {
    const tree = await renderSave(600);
    expect(tree.root.findByProps({ label: 'Save mow' }).props.variant).toBe('primary');
    expect(tree.root.findByProps({ label: 'Discard' }).props.variant).toBe('text');
  });

  it('labels the optional rows without "(optional)"; the card eyebrow carries it', async () => {
    const tree = await renderSave(600);
    const all = texts(tree);
    for (const label of ['OPTIONAL DETAILS', 'Height of cut', 'Clippings bags', 'Tools', 'Notes']) {
      expect(all).toContain(label);
    }
    expect(json(tree)).not.toContain('(optional)');
    expect(tree.root.findByProps({ accessibilityLabel: 'Mow notes' }).props.placeholder).toBe(
      'How did it go?',
    );
    // ASCII only (the photo card is mocked out here and pinned in its own test).
    expect(/[^\x00-\x7F]/.test(json(tree))).toBe(false);
  });

  it('only shows the Zones covered row with 2 or more zones', async () => {
    expect(texts(await renderSave(600))).not.toContain('Zones covered');
    propertyRepository.getOrCreateDefault.mockResolvedValue({
      id: 'prop-1',
      zones: [
        { id: 'z1', name: 'Front', areaSqFt: 100 },
        { id: 'z2', name: 'Back', areaSqFt: 100 },
      ],
    });
    expect(texts(await renderSave(600))).toContain('Zones covered');
  });
});

describe('SaveMowScreen - summary card', () => {
  const LAWN = {
    id: 'prop-1',
    zones: [
      { id: 'z1', name: 'Front', areaSqFt: 2100 },
      { id: 'z2', name: 'Back', areaSqFt: 3000 },
      { id: 'z3', name: 'Side', areaSqFt: 1100 },
    ],
  };
  const meta = (tree: ReactTestRenderer) =>
    tree.root
      .findAll((n) => typeof n.type === 'string' && n.props.testID === 'save-mow-meta')
      .map((n) => n.props.children);
  const texts = (tree: ReactTestRenderer): string[] =>
    tree.root
      .findAll((n) => (n.type as unknown) === 'Text')
      .map((n) => [n.props.children].flat().join(''));

  it('heads the card with the mow day and shows the duration at the hero size', async () => {
    // Local-time start so the heading holds in any test timezone.
    const startedAt = new Date(2026, 10, 28, 9, 14).getTime();
    const tree = await renderSaveWith({
      startedAt,
      endedAt: startedAt + 2538 * 1000,
      durationSeconds: 2538,
    });
    expect(texts(tree)).toContain('NOV 28 - SATURDAY');
    const duration = tree.root.findAll(
      (n) => (n.type as unknown) === 'Text' && n.props.children === '42:18',
    )[0];
    expect(duration.props.style).toMatchObject({ fontSize: 40, fontWeight: '700' });
  });

  it('reads Whole lawn and the total area when every zone is selected', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(LAWN);
    expect(meta(await renderSave(600))).toEqual(['Whole lawn - 6,200 sq ft']);
  });

  it('reads the selected zone names and their combined area for a subset', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(LAWN);
    const tree = await renderSave(600);
    act(() => tree.root.findByType('ZonePicker' as never).props.onToggle('z2')); // drop Back
    expect(meta(tree)).toEqual(['Front, Side - 3,200 sq ft']);
  });

  it('omits the meta line entirely with no lawn drawn', async () => {
    const tree = await renderSave(600); // zones: []
    expect(meta(tree)).toEqual([]);
    expect(JSON.stringify(tree.toJSON())).not.toContain('sq ft');
    expect(JSON.stringify(tree.toJSON())).not.toContain('Whole lawn');
  });
});

describe('SaveMowScreen - height of cut and bags steppers', () => {
  const press = (tree: ReactTestRenderer, label: string) =>
    act(() => tree.root.findByProps({ accessibilityLabel: label }).props.onPress());
  const has = (tree: ReactTestRenderer, label: string) =>
    tree.root.findAllByProps({ accessibilityLabel: label }).length > 0;
  const savedPayload = (): Record<string, unknown> =>
    (mowRepository.saveMow as jest.Mock).mock.calls[0][0];

  it('HOC: Set seeds the default, the stepper moves by 0.25, and the value saves', async () => {
    const tree = await renderSave(600);
    expect(has(tree, 'Set height of cut')).toBe(true);

    press(tree, 'Set height of cut'); // 3"
    expect(has(tree, 'Set height of cut')).toBe(false);
    expect(has(tree, 'Height of cut 3"')).toBe(true);
    press(tree, 'Decrease height of cut'); // 2.75"
    press(tree, 'Decrease height of cut'); // 2.5"
    press(tree, 'Increase height of cut'); // 2.75"
    expect(has(tree, 'Height of cut 2.75"')).toBe(true);

    await pressSave(tree);
    expect(savedPayload()).toEqual(expect.objectContaining({ hocInches: 2.75 }));
  });

  it('HOC: prefills from the last mow, and Clear returns it to unset (omitted on save)', async () => {
    mowRepository.listMows.mockResolvedValue([{ id: 'm0', startedAt: 1, hocInches: 0.75 }]);
    const tree = await renderSave(600);
    expect(has(tree, 'Height of cut 0.75"')).toBe(true);

    press(tree, 'Clear height of cut');
    expect(has(tree, 'Set height of cut')).toBe(true);

    await pressSave(tree);
    expect('hocInches' in savedPayload()).toBe(false);
  });

  it('bags: Add becomes a stepper, steps by one, and Clear returns to Add', async () => {
    const tree = await renderSave(600);
    press(tree, 'Add clippings bags'); // 1
    expect(has(tree, 'Add clippings bags')).toBe(false);
    press(tree, 'Increase clippings bags'); // 2
    expect(has(tree, 'Clippings bags 2 bags')).toBe(true);

    press(tree, 'Clear clippings bags');
    expect(has(tree, 'Add clippings bags')).toBe(true);

    await pressSave(tree);
    expect('clippingBags' in savedPayload()).toBe(false);
  });

  it('the HOC info alert stays reachable from the row', async () => {
    const tree = await renderSave(600);
    press(tree, 'About height of cut');
    expect((Alert.alert as jest.Mock).mock.calls[0][0]).toBe('Height of cut');
    expect(mowRepository.saveMow).not.toHaveBeenCalled();
  });
});

describe('SaveMowScreen - leaf cleanup job', () => {
  const texts = (tree: ReactTestRenderer): string[] =>
    tree.root
      .findAll((n) => (n.type as unknown) === 'Text')
      .map((n) => [n.props.children].flat().join(''));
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
  /** The bags row's `Add` pill (a plain pressable, not a chip). */
  async function pressAdd(tree: ReactTestRenderer, accessibilityLabel: string): Promise<void> {
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel }).props.onPress();
    });
  }
  async function pressLabel(tree: ReactTestRenderer, label: string): Promise<void> {
    await act(async () => {
      tree.root.findByProps({ label }).props.onPress();
    });
  }
  function savedPayload(): Record<string, unknown> {
    return (mowRepository.saveMow as jest.Mock).mock.calls[0][0];
  }

  it('opens on Mow even when the last session was a leaf cleanup, and a plain save stores no job', async () => {
    mowRepository.listMows.mockResolvedValue([{ id: 'm0', job: 'leaf_cleanup' }]);
    const tree = await renderSave(600);

    expect(chip(tree, 'Job: Mow').props.accessibilityState.selected).toBe(true);
    expect(chip(tree, 'Job: Leaf cleanup').props.accessibilityState.selected).toBe(false);
    expect(texts(tree)).toContain('Height of cut');
    expect(texts(tree)).not.toContain('Method');

    await pressSave(tree);
    expect('job' in savedPayload()).toBe(false);
    expect('leafMethods' in savedPayload()).toBe(false);
  });

  it('choosing Leaf cleanup swaps height of cut and tools for the methods', async () => {
    const tree = await renderSave(600);
    await press(tree, 'Job: Leaf cleanup');

    const all = texts(tree);
    expect(all).toContain('Method');
    expect(all).toContain('Leaf bags');
    expect(all).not.toContain('Height of cut');
    expect(all).not.toContain('Tools');
    expect(all).not.toContain('Clippings bags');
    for (const label of ['Sweeper', 'Blower', 'Mulching mower']) {
      expect(chip(tree, label).props.accessibilityState.checked).toBe(false);
    }
    expect(tree.root.findByProps({ label: 'Save leaf cleanup' }).props.variant).toBe('primary');
    expect(tree.root.findAllByProps({ label: 'Save mow' })).toHaveLength(0);
    // ASCII only.
    expect(/[^\x00-\x7F]/.test(JSON.stringify(tree.toJSON()))).toBe(false);
  });

  it('saves the job and its methods, and none of the prefilled mow details', async () => {
    // The last mow prefills a height of cut and tools; neither belongs on a leaf cleanup.
    mowRepository.listMows.mockResolvedValue([
      { id: 'm0', hocInches: 2.5, toolTypes: ['mower', 'edger'] },
    ]);
    const tree = await renderSave(600);
    await press(tree, 'Job: Leaf cleanup');
    await press(tree, 'Mulching mower');
    await press(tree, 'Sweeper');
    await pressLabel(tree, 'Save leaf cleanup');

    expect(savedPayload()).toEqual({
      propertyId: 'prop-1',
      startedAt: STARTED_AT,
      endedAt: STARTED_AT + 600 * 1000,
      durationSeconds: 600,
      job: 'leaf_cleanup',
      leafMethods: ['sweeper', 'mulching_mower'], // canonical order
    });
    expect(navigation.replace).toHaveBeenCalledWith('MowSaved', { mowId: 'mow-1' });
  });

  it('a leaf cleanup with no method chosen stores the job alone', async () => {
    const tree = await renderSave(600);
    await press(tree, 'Job: Leaf cleanup');
    await pressLabel(tree, 'Save leaf cleanup');

    expect(savedPayload().job).toBe('leaf_cleanup');
    expect('leafMethods' in savedPayload()).toBe(false);
  });

  it('switching back to Mow saves a mow: prefills intact, no job, no methods', async () => {
    mowRepository.listMows.mockResolvedValue([{ id: 'm0', hocInches: 2.5, toolTypes: ['mower'] }]);
    const tree = await renderSave(600);
    await press(tree, 'Job: Leaf cleanup');
    await press(tree, 'Blower');
    await press(tree, 'Job: Mow');
    await pressSave(tree);

    expect(savedPayload()).toEqual(
      expect.objectContaining({ hocInches: 2.5, toolTypes: ['mower'] }),
    );
    expect('job' in savedPayload()).toBe(false);
    expect('leafMethods' in savedPayload()).toBe(false);
  });

  it('seeds leaf bags from the last leaf cleanup, never from a mow, and saves the count', async () => {
    mowRepository.listMows.mockResolvedValue([
      { id: 'm2', clippingBags: 2 }, // newest: a mow
      { id: 'm1', job: 'leaf_cleanup', clippingBags: 9 },
    ]);
    const tree = await renderSave(600);
    await press(tree, 'Job: Leaf cleanup');
    await pressAdd(tree, 'Add leaf bags');
    await pressLabel(tree, 'Save leaf cleanup');

    expect(savedPayload()).toEqual(
      expect.objectContaining({ job: 'leaf_cleanup', clippingBags: 9 }),
    );
  });

  it('a mow seeds its bags from the last mow, not from a newer leaf cleanup', async () => {
    mowRepository.listMows.mockResolvedValue([
      { id: 'm2', job: 'leaf_cleanup', clippingBags: 9 },
      { id: 'm1', clippingBags: 2 },
    ]);
    const tree = await renderSave(600);
    await pressAdd(tree, 'Add clippings bags');
    await pressSave(tree);

    expect(savedPayload()).toEqual(expect.objectContaining({ clippingBags: 2 }));
  });

  it('switching the job clears a bag count entered for the other job', async () => {
    const tree = await renderSave(600);
    await pressAdd(tree, 'Add clippings bags');
    await press(tree, 'Job: Leaf cleanup');

    expect(tree.root.findByProps({ accessibilityLabel: 'Add leaf bags' })).toBeTruthy();
    await pressLabel(tree, 'Save leaf cleanup');
    expect('clippingBags' in savedPayload()).toBe(false);
  });

  it('the short-session confirm names the leaf cleanup', async () => {
    const tree = await renderSave(120);
    await press(tree, 'Job: Leaf cleanup');
    await pressLabel(tree, 'Save leaf cleanup');

    expect((Alert.alert as jest.Mock).mock.calls[0][0]).toBe(
      'That was quick - save this 2m 0s leaf cleanup?',
    );
    await pressAlertButton('Save anyway');
    expect(savedPayload().job).toBe('leaf_cleanup');
  });
});

describe('SaveMowScreen - logged by hand (manual)', () => {
  // Local time, like the pickers. Wed Dec 9 2026, 1:41 pm.
  const NOW = new Date(2026, 11, 9, 13, 41).getTime();
  const MIN = 60_000;

  async function renderManual(d: DraftMow): Promise<ReactTestRenderer> {
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(
        <SaveMowScreen
          navigation={navigation as never}
          route={{ params: { draft: d, manual: true } } as never}
        />,
      );
    });
    return tree;
  }
  const minutesInput = (t: ReactTestRenderer) =>
    t.root.findByProps({ accessibilityLabel: 'Mow duration in minutes' });
  async function typeMinutes(t: ReactTestRenderer, value: string): Promise<void> {
    await act(async () => {
      minutesInput(t).props.onChangeText(value);
    });
  }
  async function pickDate(t: ReactTestRenderer, testID: string, date: Date): Promise<void> {
    await act(async () => {
      t.root.findByProps({ testID }).props.onValueChange({}, date);
    });
  }
  const text = (t: ReactTestRenderer) => JSON.stringify(t.toJSON());

  beforeEach(() => {
    jest.spyOn(Date, 'now').mockImplementation(() => NOW);
  });
  afterEach(() => {
    (Date.now as jest.Mock).mockRestore?.();
  });

  const newEntry = () => ({
    startedAt: NOW - 60 * MIN,
    endedAt: NOW - 60 * MIN,
    durationSeconds: 0,
  });

  it('swaps the summary for a WHEN card: date, start time, duration, and the job', async () => {
    const t = await renderManual(newEntry());
    expect(text(t)).toContain('"WHEN"');
    for (const label of ['Date', 'Start time', 'Duration', 'Job']) {
      expect(text(t)).toContain(`"${label}"`);
    }
    // No timer readout, and the minutes start empty.
    expect(text(t)).not.toContain('0:00');
    expect(minutesInput(t).props.value).toBe('');
    // The date picker stops at today.
    const max = t.root.findByProps({ testID: 'mow-date-picker' }).props.maximumDate as Date;
    expect(max.getTime()).toBeGreaterThanOrEqual(NOW);
  });

  it('an empty duration alerts and saves nothing', async () => {
    const t = await renderManual(newEntry());
    await pressSave(t);
    expect(Alert.alert).toHaveBeenCalledWith(
      'Check the duration',
      'Enter the minutes it took, from 1 to 1440.',
    );
    expect(mowRepository.saveMow).not.toHaveBeenCalled();
  });

  it('saves the picked date and start time with the typed minutes, then Mow saved', async () => {
    const t = await renderManual(newEntry());
    await pickDate(t, 'mow-date-picker', new Date(2026, 11, 5, 0, 0));
    await pickDate(t, 'mow-time-picker', new Date(2026, 0, 1, 8, 15));
    await typeMinutes(t, '45');
    await pressSave(t);

    const start = new Date(2026, 11, 5, 8, 15).getTime();
    expect(mowRepository.saveMow).toHaveBeenCalledWith(
      expect.objectContaining({
        startedAt: start,
        endedAt: start + 45 * MIN,
        durationSeconds: 2700,
      }),
    );
    expect(navigation.replace).toHaveBeenCalledWith('MowSaved', { mowId: 'mow-1' });
    expect(analytics.track).toHaveBeenCalledTimes(1);
  });

  it('a short typed duration saves with no short-mow confirm', async () => {
    const t = await renderManual(newEntry());
    await typeMinutes(t, '2');
    await pressSave(t);
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mowRepository.saveMow).toHaveBeenCalledWith(
      expect.objectContaining({ durationSeconds: 120 }),
    );
  });

  it('a session that would end after now alerts and saves nothing', async () => {
    const t = await renderManual(newEntry()); // starts 12:41
    await typeMinutes(t, '90'); // would end 2:11 pm
    await pressSave(t);
    expect(Alert.alert).toHaveBeenCalledWith(
      'Check the time',
      'A past session has to end before now. Move the start time or the date back.',
    );
    expect(mowRepository.saveMow).not.toHaveBeenCalled();
  });

  it("a past session gets no weather (it would be today's), but still asks for activity", async () => {
    const t = await renderManual(newEntry());
    await pickDate(t, 'mow-date-picker', new Date(2026, 11, 5, 0, 0));
    await typeMinutes(t, '45');
    await pressSave(t);
    expect(captureWeatherForMow).not.toHaveBeenCalled();
    expect(captureActivityForMow).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'mow-1', durationSeconds: 2700 }),
    );
  });

  it('a session that just ended gets weather like a timer session', async () => {
    const t = await renderManual(newEntry()); // starts 12:41
    await typeMinutes(t, '50'); // ended 1:31 pm, 10 minutes ago
    await pressSave(t);
    expect(captureWeatherForMow).toHaveBeenCalledWith('mow-1');
  });

  it('a recovered unfinished mow opens with its own date, time, and minutes', async () => {
    const startedAt = new Date(2026, 11, 8, 17, 20).getTime();
    const t = await renderManual({
      startedAt,
      endedAt: startedAt + 38 * MIN,
      durationSeconds: 38 * 60,
    });
    expect(minutesInput(t).props.value).toBe('38');
    await pressSave(t);
    expect(mowRepository.saveMow).toHaveBeenCalledWith(
      expect.objectContaining({ startedAt, endedAt: startedAt + 38 * MIN, durationSeconds: 2280 }),
    );
  });

  it('a recovered mow saved untouched keeps its seconds, exact duration, and paused time', async () => {
    const startedAt = new Date(2026, 11, 8, 17, 20, 37).getTime();
    const d = { startedAt, endedAt: startedAt + 55 * MIN, durationSeconds: 38 * 60 + 19 };
    const t = await renderManual(d);
    await pressSave(t);
    expect(mowRepository.saveMow).toHaveBeenCalledWith(expect.objectContaining(d));
  });

  it('a recovered mow with an edited field is rebuilt from the fields', async () => {
    const startedAt = new Date(2026, 11, 8, 17, 20, 37).getTime();
    const t = await renderManual({
      startedAt,
      endedAt: startedAt + 55 * MIN,
      durationSeconds: 38 * 60 + 19,
    });
    await typeMinutes(t, '40');
    await pressSave(t);
    const start = new Date(2026, 11, 8, 17, 20).getTime();
    expect(mowRepository.saveMow).toHaveBeenCalledWith(
      expect.objectContaining({
        startedAt: start,
        endedAt: start + 40 * MIN,
        durationSeconds: 2400,
      }),
    );
  });

  it('a leaf cleanup logged by hand saves its job and labels the fields for VoiceOver', async () => {
    const t = await renderManual(newEntry());
    await act(async () => {
      t.root.findByProps({ label: 'Leaf cleanup' }).props.onPress();
    });
    expect(
      t.root.findAllByProps({ accessibilityLabel: 'Leaf cleanup duration in minutes' }).length,
    ).toBeGreaterThan(0);
    await act(async () => {
      t.root
        .findByProps({ accessibilityLabel: 'Leaf cleanup duration in minutes' })
        .props.onChangeText('30');
    });
    await act(async () => {
      t.root.findByProps({ label: 'Save leaf cleanup' }).props.onPress();
    });
    expect(mowRepository.saveMow).toHaveBeenCalledWith(
      expect.objectContaining({ job: 'leaf_cleanup', durationSeconds: 1800 }),
    );
  });
});

describe('SaveMowScreen - pre-emergent job', () => {
  async function choosePre(tree: ReactTestRenderer): Promise<void> {
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Job: Pre-emergent' }).props.onPress();
    });
  }
  const text = (t: ReactTestRenderer) => JSON.stringify(t.toJSON());
  async function type(t: ReactTestRenderer, label: string, value: string): Promise<void> {
    await act(async () => {
      t.root.findByProps({ accessibilityLabel: label }).props.onChangeText(value);
    });
  }
  async function pressSavePre(t: ReactTestRenderer): Promise<void> {
    await act(async () => {
      t.root.findByProps({ label: 'Save pre-emergent' }).props.onPress();
    });
  }

  beforeEach(() => {
    // A mow history with a HOC, tools, and bags: none of it may reach a pre-emergent.
    mowRepository.listMows.mockResolvedValue([
      {
        id: 'old',
        propertyId: 'prop-1',
        startedAt: 1,
        endedAt: 2,
        durationSeconds: 1,
        hocInches: 2.5,
        toolTypes: ['mower'],
        clippingBags: 2,
      },
    ]);
  });

  it('offers three job chips in order', async () => {
    const t = await renderSave(1800);
    const labels = t.root
      .findAll(
        (n) =>
          typeof n.props.accessibilityLabel === 'string' &&
          n.props.accessibilityLabel.startsWith('Job: ') &&
          typeof n.props.onPress === 'function' &&
          n.props.label,
      )
      .map((n) => n.props.label);
    expect(labels).toEqual(['Mow', 'Leaf cleanup', 'Pre-emergent']);
  });

  it('swaps height of cut, bags, and tools for product, rate, and watered in', async () => {
    const t = await renderSave(1800);
    await choosePre(t);
    for (const gone of ['Height of cut', 'Tools', 'Method', 'Add bags']) {
      expect(text(t)).not.toContain(`"${gone}"`);
    }
    for (const row of ['Product', 'Rate', 'Watered in', 'per 1,000 sq ft', 'lb', 'oz', 'fl oz']) {
      expect(text(t)).toContain(`"${row}"`);
    }
    expect(t.root.findByProps({ accessibilityLabel: 'Product' }).props.placeholder).toBe(
      'Name on the bag',
    );
    // lb is chosen by default; watered in starts unanswered.
    expect(t.root.findByProps({ label: 'lb' }).props.selected).toBe(true);
    expect(
      t.root.findAllByProps({ accessibilityLabel: 'Pre-emergent notes' }).length,
    ).toBeGreaterThan(0);
  });

  it('saves the job and its details, and none of the prefilled mow details', async () => {
    const t = await renderSave(1800);
    await choosePre(t);
    await type(t, 'Product', '  Prodiamine 65 WDG ');
    await type(t, 'Rate', '.37');
    await act(async () => {
      t.root.findByProps({ label: 'oz' }).props.onPress();
    });
    // Watered in: Yes.
    const yes = t.root.findAll(
      (n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel === 'Yes',
    )[0];
    await act(async () => {
      yes.props.onPress();
    });
    await pressSavePre(t);

    const saved = mowRepository.saveMow.mock.calls[0][0];
    expect(saved).toMatchObject({
      job: 'pre_emergent',
      preEmergent: {
        product: 'Prodiamine 65 WDG',
        rate: { value: 0.37, unit: 'oz_per_k' },
        wateredIn: true,
      },
    });
    for (const key of ['hocInches', 'toolTypes', 'clippingBags', 'leafMethods']) {
      expect(key in saved).toBe(false);
    }
    expect(analytics.track).toHaveBeenCalledWith(
      expect.objectContaining({ properties: expect.objectContaining({ job: 'pre_emergent' }) }),
    );
  });

  it('a pre-emergent with nothing entered saves the job alone', async () => {
    const t = await renderSave(1800);
    await choosePre(t);
    await pressSavePre(t);
    const saved = mowRepository.saveMow.mock.calls[0][0];
    expect(saved.job).toBe('pre_emergent');
    expect('preEmergent' in saved).toBe(false);
  });

  it('a rate that does not parse shows the line and blocks Save until fixed or cleared', async () => {
    const t = await renderSave(1800);
    await choosePre(t);
    await type(t, 'Rate', '120');
    expect(text(t)).toContain('Enter a rate like 0.37');
    expect(t.root.findByProps({ label: 'Save pre-emergent' }).props.disabled).toBe(true);
    await pressSavePre(t);
    expect(mowRepository.saveMow).not.toHaveBeenCalled();

    await type(t, 'Rate', '');
    expect(text(t)).not.toContain('Enter a rate like 0.37');
    expect(t.root.findByProps({ label: 'Save pre-emergent' }).props.disabled).toBe(false);
  });

  it('keeps what was typed when switching job and back', async () => {
    const t = await renderSave(1800);
    await choosePre(t);
    await type(t, 'Product', 'Barricade');
    await act(async () => {
      t.root.findByProps({ accessibilityLabel: 'Job: Mow' }).props.onPress();
    });
    await choosePre(t);
    expect(t.root.findByProps({ accessibilityLabel: 'Product' }).props.value).toBe('Barricade');
  });

  it('a mow does not store anything typed while the pre-emergent chip was chosen', async () => {
    const t = await renderSave(1800);
    await choosePre(t);
    await type(t, 'Product', 'Barricade');
    await act(async () => {
      t.root.findByProps({ accessibilityLabel: 'Job: Mow' }).props.onPress();
    });
    await pressSave(t);
    const saved = mowRepository.saveMow.mock.calls[0][0];
    expect('job' in saved).toBe(false);
    expect('preEmergent' in saved).toBe(false);
  });

  it('a failed write names the pre-emergent', async () => {
    mowRepository.saveMow.mockRejectedValueOnce(new Error('disk'));
    const t = await renderSave(1800);
    await choosePre(t);
    await pressSavePre(t);
    expect(Alert.alert).toHaveBeenCalledWith('Could not save pre-emergent', 'Please try again.');
  });
});

describe('SaveMowScreen - from the Before you mow card (D-113)', () => {
  const STAGED = 'file:///app/mow-photos/staged.jpg';
  const fromCard = (): DraftMow => ({ ...draft(1800), beforePhotoUri: STAGED, hocInches: 3 });
  function savedPayload(): Record<string, unknown> {
    return (mowRepository.saveMow as jest.Mock).mock.calls[0][0];
  }

  it('carries the checked Smart checklists ids into the saved mow (D-117)', async () => {
    const tree = await renderSaveWith({ ...fromCard(), checks: ['raise_deck', 'sharpen_blade'] });
    await pressSave(tree);
    expect(savedPayload()).toEqual(
      expect.objectContaining({ checks: ['raise_deck', 'sharpen_blade'] }),
    );
  });

  it('no checked items: no checks field', async () => {
    const tree = await renderSaveWith(fromCard());
    await pressSave(tree);
    expect(savedPayload()).not.toHaveProperty('checks');
  });

  it('fills the Before tile and the height of cut, over the last mow prefill', async () => {
    mowRepository.listMows.mockResolvedValue([{ id: 'm0', hocInches: 2.5 }]);
    const tree = await renderSaveWith(fromCard());
    expect(tree.root.findByType('PhotoSlots' as never).props.before).toBe(STAGED);
    await pressSave(tree);
    expect(savedPayload()).toEqual(
      expect.objectContaining({ beforePhotoUri: STAGED, hocInches: 3 }),
    );
    // Adopted by the save: nothing to delete, now or on leaving.
    act(() => tree.unmount());
    expect(mowRepository.releaseStagedPhoto).not.toHaveBeenCalled();
  });

  it('a leaf cleanup drops the height of cut and keeps the Before photo', async () => {
    const tree = await renderSaveWith(fromCard());
    await act(async () => {
      tree.root
        .find(
          (n) =>
            n.props.accessibilityLabel === 'Job: Leaf cleanup' &&
            n.props.accessibilityState !== undefined,
        )
        .props.onPress();
    });
    await act(async () => {
      tree.root.findByProps({ label: 'Save leaf cleanup' }).props.onPress();
    });
    expect(savedPayload()).toEqual(
      expect.objectContaining({ job: 'leaf_cleanup', beforePhotoUri: STAGED }),
    );
    expect('hocInches' in savedPayload()).toBe(false);
  });

  it('Discard deletes the staged photo', async () => {
    const tree = await renderSaveWith(fromCard());
    await act(async () => {
      tree.root.findByProps({ label: 'Discard' }).props.onPress();
    });
    expect(navigation.goBack).toHaveBeenCalled();
    act(() => tree.unmount()); // goBack unmounts the form
    expect(mowRepository.releaseStagedPhoto).toHaveBeenCalledWith(STAGED);
  });

  it('a staged photo replaced on this form is deleted once the save lands', async () => {
    const tree = await renderSaveWith(fromCard());
    act(() => {
      tree.root.findByType('PhotoSlots' as never).props.onChange('before', 'file:///tmp/other.jpg');
    });
    mowRepository.saveMow.mockImplementationOnce(async (input: object) => ({
      ...input,
      beforePhotoUri: 'file:///app/mow-photos/other.jpg',
      id: 'mow-1',
    }));
    await pressSave(tree);
    expect(mowRepository.releaseStagedPhoto).toHaveBeenCalledWith(STAGED);
    expect(mowRepository.releaseStagedPhoto).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
    expect(mowRepository.releaseStagedPhoto).toHaveBeenCalledTimes(1);
  });

  it('a failed save keeps the staged photo for the retry', async () => {
    mowRepository.saveMow.mockRejectedValueOnce(new Error('disk'));
    const tree = await renderSaveWith(fromCard());
    await pressSave(tree);
    expect(mowRepository.releaseStagedPhoto).not.toHaveBeenCalled();
    await pressSave(tree);
    expect(mowRepository.saveMow).toHaveBeenLastCalledWith(
      expect.objectContaining({ beforePhotoUri: STAGED }),
    );
  });

  it('a height of cut cleared on the card opens unset, not on the last mow', async () => {
    mowRepository.listMows.mockResolvedValue([{ id: 'm0', hocInches: 2.5 }]);
    const tree = await renderSaveWith({ ...draft(1800), hocInches: null });
    await pressSave(tree);
    expect('hocInches' in savedPayload()).toBe(false);
  });

  it('leaving by back without Discard deletes the staged photo', async () => {
    const tree = await renderSaveWith(fromCard());
    act(() => tree.unmount());
    expect(mowRepository.releaseStagedPhoto).toHaveBeenCalledWith(STAGED);
  });

  it('leaving mid-save never deletes the photo the save is writing', async () => {
    let finish!: () => void;
    mowRepository.saveMow.mockImplementationOnce(
      (input: object) =>
        new Promise((r) => (finish = () => r({ ...input, id: 'mow-1' }))),
    );
    const tree = await renderSaveWith(fromCard());
    await pressSave(tree);
    act(() => tree.unmount()); // swipe back while the write runs
    expect(mowRepository.releaseStagedPhoto).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(mowRepository.releaseStagedPhoto).not.toHaveBeenCalled();
  });

  it('a save that fails after the form was left deletes the staged photo', async () => {
    let fail!: () => void;
    mowRepository.saveMow.mockImplementationOnce(
      () => new Promise((_r, reject) => (fail = () => reject(new Error('disk')))),
    );
    const tree = await renderSaveWith(fromCard());
    await pressSave(tree);
    act(() => tree.unmount());
    await act(async () => fail());
    expect(mowRepository.releaseStagedPhoto).toHaveBeenCalledWith(STAGED);
    expect(Alert.alert).not.toHaveBeenCalled();
  });
});

