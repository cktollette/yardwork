import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Alert, Linking } from 'react-native';
import type { Property, Zone } from '../mow/models';
import FirstRunScreen, { GOAL_ADVANCE_MS, ZONE_FINDER_URL } from './FirstRunScreen';
import { readFirstRunRecord } from './firstRunStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('../analytics', () => ({ analytics: { track: jest.fn() } }));
jest.mock('../mow/asyncStorageRepositories', () => ({
  mowRepository: { listMows: jest.fn() },
  propertyRepository: {
    getOrCreateDefault: jest.fn(),
    updateLocation: jest.fn(),
    updateZone: jest.fn(),
  },
}));
jest.mock('../reminder', () => ({
  reminderService: {
    getPermission: jest.fn(),
    requestPermission: jest.fn(),
  },
  readAskedYear: jest.fn(),
  writeAskedYear: jest.fn(),
}));
jest.mock('../lawn/prompts', () => ({ dismissOnboarding: jest.fn(() => Promise.resolve()) }));

const { analytics } = require('../analytics');
const { mowRepository, propertyRepository } = require('../mow/asyncStorageRepositories');
const reminder = require('../reminder');
const prompts = require('../lawn/prompts');

const NOW = new Date(2027, 0, 27, 10).getTime();

function prop(over: Partial<Property> = {}): Property {
  return { id: 'p1', name: 'My Lawn', createdAt: 0, zones: [], ...over };
}
function zone(id: string, areaSqFt: number, grassType?: string): Zone {
  return { id, name: id, vertices: [], areaSqFt, ...(grassType ? { grassType } : {}) };
}

let focusListener: (() => void) | null;
const navigation = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  addListener: jest.fn((event: string, cb: () => void) => {
    if (event === 'focus') focusListener = cb;
    return () => {
      focusListener = null;
    };
  }),
};

type Node = ReactTestRenderer['root'];
const texts = (tree: ReactTestRenderer): string[] =>
  tree.root
    .findAll((n) => (n.type as unknown) === 'Text')
    .map((n) => [n.props.children].flat().join(''));
const pressable = (tree: ReactTestRenderer, label: string): Node =>
  tree.root.find(
    (n) =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function' &&
      n.props.accessibilityRole !== undefined,
  );
const press = async (tree: ReactTestRenderer, label: string) =>
  act(async () => {
    pressable(tree, label).props.onPress();
  });
const button = (tree: ReactTestRenderer, label: string): Node =>
  tree.root.find((n) => n.props.label === label && typeof n.props.onPress === 'function');
const stepId = (tree: ReactTestRenderer): string =>
  tree.root.find((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('first-run-'))
    .props.testID;
async function render(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<FirstRunScreen navigation={navigation as never} route={{} as never} />);
  });
  await act(async () => {});
  return tree;
}

async function pickGoal(tree: ReactTestRenderer, title: string) {
  await press(tree, title);
  await act(async () => {
    jest.advanceTimersByTime(GOAL_ADVANCE_MS);
  });
}

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
  jest.clearAllMocks();
  await require('@react-native-async-storage/async-storage').clear();
  focusListener = null;
  propertyRepository.getOrCreateDefault.mockResolvedValue(prop());
  mowRepository.listMows.mockResolvedValue([]);
  propertyRepository.updateLocation.mockImplementation(
    async (_id: string, patch: Partial<Property>) => prop(patch),
  );
  reminder.reminderService.getPermission.mockResolvedValue('undetermined');
  reminder.readAskedYear.mockResolvedValue(null);
  reminder.writeAskedYear.mockResolvedValue(undefined);
});
afterEach(() => {
  jest.useRealTimers();
});

describe('FirstRunScreen - steps (D-129)', () => {
  it('opens on the goal with four segments, one filled; no back on step 1', async () => {
    const tree = await render();
    expect(stepId(tree)).toBe('first-run-goal');
    expect(texts(tree)).toContain('What do you want from your lawn?');
    const segments = tree.root.findAll(
      (n) => typeof n.type === 'string' && /^progress-/.test(n.props.testID ?? ''),
    );
    expect(segments).toHaveLength(4);
    expect(segments.filter((n) => n.props.testID === 'progress-filled')).toHaveLength(1);
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Back')).toHaveLength(0);
  });

  it('step 1 checks the tapped row and moves on after 200 ms', async () => {
    const tree = await render();
    await press(tree, 'Get ahead of weeds');
    expect(tree.root.findAllByProps({ testID: 'goal-check' }).length).toBeGreaterThan(0);
    expect(stepId(tree)).toBe('first-run-goal');
    await act(async () => {
      jest.advanceTimersByTime(GOAL_ADVANCE_MS);
    });
    expect(stepId(tree)).toBe('first-run-zone');
  });

  it('leaves out answered steps and counts only the rest', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(
      prop({ hardinessZone: '8a', zones: [zone('z1', 3000)] }),
    );
    const tree = await render();
    const count = () =>
      tree.root.findAll(
        (n) => typeof n.type === 'string' && /^progress-/.test(n.props.testID ?? ''),
      ).length;
    expect(count()).toBe(2); // goal + grass
    await press(tree, 'Skip');
    expect(stepId(tree)).toBe('first-run-grass');
    await press(tree, 'Skip');
    expect(stepId(tree)).toBe('first-run-result');
  });

  it('with nothing missing but the goal, skipping it lands on the result', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(
      prop({ hardinessZone: '8a', zones: [zone('z1', 3000, 'Bermuda')] }),
    );
    const tree = await render();
    await press(tree, 'Skip');
    expect(stepId(tree)).toBe('first-run-result');
  });

  it('every Skip moves on without saving anything', async () => {
    const tree = await render();
    for (const expected of ['first-run-zone', 'first-run-grass', 'first-run-trace', 'first-run-result']) {
      await press(tree, 'Skip');
      expect(stepId(tree)).toBe(expected);
    }
    expect(propertyRepository.updateLocation).not.toHaveBeenCalled();
    expect(propertyRepository.updateZone).not.toHaveBeenCalled();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('Continue is disabled until a zone is chosen, then saves it through the repository', async () => {
    const tree = await render();
    await press(tree, 'Skip');
    expect(button(tree, 'Continue').props.disabled).toBe(true);
    await press(tree, 'Zone 8a');
    expect(button(tree, 'Continue').props.disabled).toBe(false);
    await act(async () => button(tree, 'Continue').props.onPress());
    expect(propertyRepository.updateLocation).toHaveBeenCalledWith('p1', { hardinessZone: '8a' });
    expect(stepId(tree)).toBe('first-run-grass');
  });

  it('a failed zone save alerts and keeps the step', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    propertyRepository.updateLocation.mockRejectedValue(new Error('io'));
    const tree = await render();
    await press(tree, 'Skip');
    await press(tree, 'Zone 7b');
    await act(async () => button(tree, 'Continue').props.onPress());
    expect(alert).toHaveBeenCalledWith('Could not save your zone', 'Please try again.');
    expect(stepId(tree)).toBe('first-run-zone');
    alert.mockRestore();
    warn.mockRestore();
  });

  it('Find your zone opens the USDA map', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const tree = await render();
    await press(tree, 'Skip');
    await press(tree, 'Find your zone');
    expect(open).toHaveBeenCalledWith(ZONE_FINDER_URL);
    open.mockRestore();
  });

  it('the back chevron returns to the previous step', async () => {
    const tree = await render();
    await press(tree, 'Skip');
    await press(tree, 'Skip');
    expect(stepId(tree)).toBe('first-run-grass');
    await press(tree, 'Back');
    expect(stepId(tree)).toBe('first-run-zone');
  });

  it('Continue on grass is disabled until a type is chosen', async () => {
    const tree = await render();
    await press(tree, 'Skip');
    await press(tree, 'Skip');
    expect(button(tree, 'Continue').props.disabled).toBe(true);
    await press(tree, 'Bermuda');
    expect(button(tree, 'Continue').props.disabled).toBe(false);
  });
});

describe('FirstRunScreen - review fixes', () => {
  it('Skip after a goal tap drops the goal', async () => {
    const tree = await render();
    await press(tree, 'See my numbers');
    await press(tree, 'Skip');
    expect(stepId(tree)).toBe('first-run-zone');
    await act(async () => {
      jest.advanceTimersByTime(GOAL_ADVANCE_MS);
    });
    expect(stepId(tree)).toBe('first-run-zone'); // the pending advance was cancelled
    while (stepId(tree) !== 'first-run-result') await press(tree, 'Skip');
    await act(async () => button(tree, 'Go to Klippa').props.onPress());
    expect(analytics.track).toHaveBeenCalledWith({
      name: 'first_run_finished',
      properties: expect.objectContaining({ goal: 'none' }),
    });
  });

  it('goal schedule: the header asks for the last mow, and that button is the filled one', async () => {
    const tree = await render();
    await press(tree, 'Mow on a steady schedule');
    await act(async () => {
      jest.advanceTimersByTime(GOAL_ADVANCE_MS);
    });
    while (stepId(tree) !== 'first-run-result') await press(tree, 'Skip');
    expect(texts(tree)).toContain('Log your last mow to start the clock');
    expect(button(tree, 'Log your last mow').props.variant).toBe('primary');
    expect(button(tree, 'Go to Klippa').props.variant).toBe('secondary');
  });

  it('goal healthy: the same header and filled button as schedule', async () => {
    const tree = await render();
    await press(tree, 'Keep the lawn healthy');
    await act(async () => {
      jest.advanceTimersByTime(GOAL_ADVANCE_MS);
    });
    while (stepId(tree) !== 'first-run-result') await press(tree, 'Skip');
    expect(texts(tree)).toContain('Log your last mow to start the clock');
    expect(button(tree, 'Log your last mow').props.variant).toBe('primary');
  });

  it('goal numbers with a lawn already traced: the size leads the header', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(
      prop({ zones: [zone('a', 4000, 'Bermuda'), zone('b', 2200, 'Bermuda')] }),
    );
    const tree = await render();
    await press(tree, 'See my numbers');
    await act(async () => {
      jest.advanceTimersByTime(GOAL_ADVANCE_MS);
    });
    while (stepId(tree) !== 'first-run-result') await press(tree, 'Skip');
    expect(texts(tree)).toContain('6,200 sq ft, ready to track');
    expect(button(tree, 'Go to Klippa').props.variant).toBe('primary');
  });

  it('goal numbers with no lawn traced: the plain header, Go to Klippa filled', async () => {
    const tree = await render();
    await press(tree, 'See my numbers');
    await act(async () => {
      jest.advanceTimersByTime(GOAL_ADVANCE_MS);
    });
    while (stepId(tree) !== 'first-run-result') await press(tree, 'Skip');
    expect(texts(tree)).toContain("You're set up");
    expect(button(tree, 'Go to Klippa').props.variant).toBe('primary');
  });

  it('with a lawn already traced, the grass goes on its zones that have none, not pending', async () => {
    const traced = prop({ zones: [zone('a', 3000), zone('b', 1000)] });
    propertyRepository.getOrCreateDefault.mockResolvedValue(traced);
    propertyRepository.updateZone.mockResolvedValue(
      prop({ zones: [zone('a', 3000, 'Bermuda'), zone('b', 1000, 'Bermuda')] }),
    );
    const tree = await render();
    await press(tree, 'Skip'); // goal
    await press(tree, 'Skip'); // zone
    await press(tree, 'Bermuda');
    propertyRepository.getOrCreateDefault.mockResolvedValue(
      prop({ zones: [zone('a', 3000, 'Bermuda'), zone('b', 1000, 'Bermuda')] }),
    );
    await act(async () => button(tree, 'Continue').props.onPress());
    expect(propertyRepository.updateZone).toHaveBeenCalledTimes(2);
    expect(propertyRepository.updateZone).toHaveBeenCalledWith('p1', 'a', { grassType: 'Bermuda' });
    expect(propertyRepository.updateZone).toHaveBeenCalledWith('p1', 'b', { grassType: 'Bermuda' });
    expect(stepId(tree)).toBe('first-run-result');
    expect(texts(tree)).toContain('2 zones - Bermuda');
    await act(async () => button(tree, 'Go to Klippa').props.onPress());
    expect((await readFirstRunRecord())?.pendingGrassType).toBeUndefined();
  });

  it('a past mow saved, then lawn drawing from Mow saved, finishes as logged on return', async () => {
    const tree = await render();
    while (stepId(tree) !== 'first-run-result') await press(tree, 'Skip');
    await act(async () => button(tree, 'Log your last mow').props.onPress());
    mowRepository.listMows.mockResolvedValue([{ id: 'm1' }]);
    await act(async () => focusListener?.());
    await act(async () => {});
    expect(navigation.goBack).toHaveBeenCalled();
    expect(analytics.track).toHaveBeenCalledTimes(1);
    expect(analytics.track).toHaveBeenCalledWith({
      name: 'first_run_finished',
      properties: expect.objectContaining({ logged_past_mow: true }),
    });
  });
});

describe('FirstRunScreen - review fixes, round 2', () => {
  it('a lawn traced from Mow saved after a past mow gets the chosen grass, not pending', async () => {
    const tree = await render();
    await press(tree, 'Skip'); // goal
    await press(tree, 'Skip'); // zone
    await press(tree, 'Zoysia');
    await act(async () => button(tree, 'Continue').props.onPress());
    await press(tree, 'Skip'); // trace
    await act(async () => button(tree, 'Log your last mow').props.onPress());
    mowRepository.listMows.mockResolvedValue([{ id: 'm1' }]);
    propertyRepository.getOrCreateDefault.mockResolvedValue(prop({ zones: [zone('a', 2000)] }));
    propertyRepository.updateZone.mockResolvedValue(prop());
    await act(async () => focusListener?.());
    await act(async () => {});
    expect(propertyRepository.updateZone).toHaveBeenCalledWith('p1', 'a', { grassType: 'Zoysia' });
    expect((await readFirstRunRecord())?.pendingGrassType).toBeUndefined();
    expect(navigation.goBack).toHaveBeenCalled();
  });
});

describe('FirstRunScreen - the trace', () => {
  async function toTrace(grass?: string): Promise<ReactTestRenderer> {
    const tree = await render();
    await press(tree, 'Skip'); // goal
    await press(tree, 'Skip'); // zone
    if (grass) {
      await press(tree, grass);
      await act(async () => button(tree, 'Continue').props.onPress());
    } else {
      await press(tree, 'Skip');
    }
    expect(stepId(tree)).toBe('first-run-trace');
    return tree;
  }

  it('opens lawn drawing in create mode from the first run', async () => {
    const tree = await toTrace();
    await act(async () => button(tree, 'Trace my lawn').props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('LawnDraw', {
      propertyId: 'p1',
      mode: 'create',
      from: 'first_run',
    });
  });

  it('backing out of drawing keeps the step unchanged', async () => {
    const tree = await toTrace();
    await act(async () => button(tree, 'Trace my lawn').props.onPress());
    await act(async () => focusListener?.());
    expect(stepId(tree)).toBe('first-run-trace');
  });

  it('a saved trace gets the chosen grass on every new zone without one, then the result', async () => {
    const tree = await toTrace('Zoysia');
    await act(async () => button(tree, 'Trace my lawn').props.onPress());
    const traced = prop({ zones: [zone('a', 4000), zone('b', 2200, 'Fescue')] });
    propertyRepository.getOrCreateDefault.mockResolvedValue(traced);
    propertyRepository.updateZone.mockResolvedValue(
      prop({ zones: [zone('a', 4000, 'Zoysia'), zone('b', 2200, 'Fescue')] }),
    );
    await act(async () => focusListener?.());
    await act(async () => {});
    expect(propertyRepository.updateZone).toHaveBeenCalledTimes(1);
    expect(propertyRepository.updateZone).toHaveBeenCalledWith('p1', 'a', { grassType: 'Zoysia' });
    expect(stepId(tree)).toBe('first-run-result');
    expect(texts(tree)).toContain('Your lawn is set up');
    expect(texts(tree)).toContain('6,200');
    expect(texts(tree)).toContain('2 zones - Zoysia');
  });

  it('a skipped trace keeps the chosen grass as pending in the record', async () => {
    const tree = await toTrace('Bermuda');
    await press(tree, 'Skip');
    expect(texts(tree)).toContain("You're set up");
    await act(async () => button(tree, 'Go to Klippa').props.onPress());
    expect(await readFirstRunRecord()).toMatchObject({ outcome: 'done', pendingGrassType: 'Bermuda' });
  });
});

describe('FirstRunScreen - the result', () => {
  async function toResult(goal?: string, property?: Property): Promise<ReactTestRenderer> {
    if (property) propertyRepository.getOrCreateDefault.mockResolvedValue(property);
    const tree = await render();
    if (goal) await pickGoal(tree, goal);
    else await press(tree, 'Skip');
    while (stepId(tree) !== 'first-run-result') await press(tree, 'Skip');
    return tree;
  }
  const cardOrder = (tree: ReactTestRenderer) =>
    texts(tree).filter((t) => t === 'YOUR LAWN' || t === 'PRE-EMERGENT WINDOW');

  it('leads with the window card for the weeds goal, the lawn card otherwise', async () => {
    const zoned = prop({ hardinessZone: '8a' });
    expect(cardOrder(await toResult('Get ahead of weeds', zoned))).toEqual([
      'PRE-EMERGENT WINDOW',
      'YOUR LAWN',
    ]);
    expect(cardOrder(await toResult('See my numbers', zoned))).toEqual([
      'YOUR LAWN',
      'PRE-EMERGENT WINDOW',
    ]);
  });

  it("shows this year's window and the zone line", async () => {
    const tree = await toResult(undefined, prop({ hardinessZone: '8a' }));
    const all = texts(tree);
    expect(all.some((t) => / to /.test(t) && /^[A-Z][a-z]{2} \d/.test(t))).toBe(true);
    expect(all).toContain('Zone 8a - put it down before soil reaches 55F and crabgrass sprouts.');
    expect(all).toContain('--');
  });

  it('zone 11 has no window and no reminder line', async () => {
    const tree = await toResult(undefined, prop({ hardinessZone: '11a' }));
    expect(texts(tree)).toContain('No pre-emergent window in Zone 11a');
    expect(texts(tree)).not.toContain('Remind me when it opens');
  });

  it('no zone links back to the zone step, and Continue returns straight here', async () => {
    const tree = await toResult();
    expect(texts(tree)).toContain('Set your zone to see it');
    await press(tree, 'Choose zone');
    expect(stepId(tree)).toBe('first-run-zone');
    await press(tree, 'Zone 8b');
    await act(async () => button(tree, 'Continue').props.onPress());
    expect(stepId(tree)).toBe('first-run-result');
    expect(texts(tree)).toContain(
      'Zone 8b - put it down before soil reaches 55F and crabgrass sprouts.',
    );
  });

  it('asks for the reminder once, records the year, and then says it is set', async () => {
    reminder.reminderService.requestPermission.mockResolvedValue('granted');
    const tree = await toResult(undefined, prop({ hardinessZone: '8a' }));
    await press(tree, 'Remind me when it opens');
    expect(reminder.reminderService.requestPermission).toHaveBeenCalledTimes(1);
    expect(reminder.writeAskedYear).toHaveBeenCalledWith(2027);
    expect(texts(tree).some((t) => t.startsWith('Reminder set for '))).toBe(true);
  });

  it('granted shows the set line from the start; denied shows no line', async () => {
    reminder.reminderService.getPermission.mockResolvedValue('granted');
    let tree = await toResult(undefined, prop({ hardinessZone: '8a' }));
    expect(texts(tree).some((t) => t.startsWith('Reminder set for '))).toBe(true);
    reminder.reminderService.getPermission.mockResolvedValue('denied');
    tree = await toResult(undefined, prop({ hardinessZone: '8a' }));
    expect(texts(tree).some((t) => t.startsWith('Reminder set for '))).toBe(false);
    expect(texts(tree)).not.toContain('Remind me when it opens');
  });

  it('Go to Klippa writes the record and the old flag, sends one event, and closes', async () => {
    const tree = await toResult('Keep the lawn healthy');
    await act(async () => button(tree, 'Go to Klippa').props.onPress());
    await act(async () => {});
    expect(await readFirstRunRecord()).toEqual({
      finishedAt: NOW + GOAL_ADVANCE_MS,
      outcome: 'done',
      goal: 'healthy',
    });
    expect(prompts.dismissOnboarding).toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalled();
    await act(async () => tree.unmount());
    expect(analytics.track).toHaveBeenCalledTimes(1);
    expect(analytics.track).toHaveBeenCalledWith({
      name: 'first_run_finished',
      properties: {
        goal: 'healthy',
        zone_set: false,
        grass_set: false,
        traced: false,
        logged_past_mow: false,
      },
    });
  });

  it('skipping all four records outcome skipped', async () => {
    const tree = await toResult();
    await act(async () => button(tree, 'Go to Klippa').props.onPress());
    await act(async () => {});
    expect(await readFirstRunRecord()).toEqual({ finishedAt: NOW, outcome: 'skipped' });
  });

  it('Log your last mow opens the past-mow form; saving it (closing this screen) finishes', async () => {
    const tree = await toResult();
    await act(async () => button(tree, 'Log your last mow').props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('SaveMow', {
      draft: expect.objectContaining({ durationSeconds: 0 }),
      manual: true,
    });
    expect(analytics.track).not.toHaveBeenCalled();
    // Mow saved's Done pops to the tabs past this screen.
    await act(async () => tree.unmount());
    await act(async () => {});
    expect(analytics.track).toHaveBeenCalledWith({
      name: 'first_run_finished',
      properties: expect.objectContaining({ logged_past_mow: true }),
    });
    expect(await readFirstRunRecord()).toMatchObject({ outcome: 'skipped' });
  });

  it('a cancelled past mow returns here and does not count as logged', async () => {
    const tree = await toResult();
    await act(async () => button(tree, 'Log your last mow').props.onPress());
    await act(async () => focusListener?.());
    await act(async () => button(tree, 'Go to Klippa').props.onPress());
    expect(analytics.track).toHaveBeenCalledWith({
      name: 'first_run_finished',
      properties: expect.objectContaining({ logged_past_mow: false }),
    });
  });
});
