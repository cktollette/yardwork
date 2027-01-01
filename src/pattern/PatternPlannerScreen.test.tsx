import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import LawnArt from '../lawn/LawnArt';
import type { Position, Property, Zone } from '../mow/models';
import PatternPlannerScreen, { WHY_LINE } from './PatternPlannerScreen';
import { PATTERN_PLAN_KEY } from './planStore';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => void | (() => void)) => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const React = require('react');
    React.useEffect(cb, []);
  },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../mow/asyncStorageRepositories', () => ({
  propertyRepository: { getOrCreateDefault: jest.fn() },
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { propertyRepository } = require('../mow/asyncStorageRepositories');

const navigation = { goBack: jest.fn(), navigate: jest.fn() };

const SQUARE: Position[] = [
  [-97, 33],
  [-96.9998, 33],
  [-96.9998, 33.0002],
  [-97, 33.0002],
];
const zone = (vertices: Position[]): Zone => ({ id: 'z1', name: 'Front', vertices, areaSqFt: 900 });
const property = (zones: Zone[]): Property => ({ id: 'p1', name: 'My Lawn', createdAt: 0, zones });

async function renderPlanner(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<PatternPlannerScreen navigation={navigation as never} route={{} as never} />);
  });
  await act(async () => {});
  return tree;
}

const json = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());
const previewPattern = (tree: ReactTestRenderer) => tree.root.findByType(LawnArt).props.pattern;
const pressable = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAll(
    (n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function',
  )[0];
const segment = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAll(
    (n) =>
      typeof n.props.onPress === 'function' &&
      n.findAll((c) => c.props.children === label).length > 0,
  )[0];
const saveButton = (tree: ReactTestRenderer) =>
  tree.root.findAll(
    (n) => n.props.label === 'Use for my next mow' && typeof n.props.onPress === 'function',
  )[0];

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  propertyRepository.getOrCreateDefault.mockResolvedValue(property([zone(SQUARE)]));
});

describe('PatternPlannerScreen', () => {
  it('opens on stripes N-S with no plan, Suggested under N-S, north tag and the why line', async () => {
    const tree = await renderPlanner();
    expect(previewPattern(tree)).toEqual({ kind: 'stripes', heading: 0 });
    expect(pressable(tree, 'N-S, suggested')).toBeDefined();
    expect(
      tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'pattern-suggested'),
    ).toHaveLength(1);
    expect(tree.root.findAll((n) => n.props.testID === 'pattern-compass').length).toBeGreaterThan(0);
    expect(json(tree)).toContain(JSON.stringify(WHY_LINE));
    expect(tree.root.findByType(LawnArt).props.accessibilityLabel).toBe('Lawn drawing');
  });

  it('opens on the saved plan', async () => {
    await AsyncStorage.setItem(
      PATTERN_PLAN_KEY,
      JSON.stringify({ version: 1, plan: { kind: 'diamonds', heading: 135 } }),
    );
    const tree = await renderPlanner();
    expect(previewPattern(tree)).toEqual({ kind: 'diamonds', heading: 135 });
  });

  it('previews live and saves nothing until Use for my next mow', async () => {
    const tree = await renderPlanner();
    await act(async () => segment(tree, 'Checkerboard').props.onPress());
    await act(async () => pressable(tree, 'NE-SW').props.onPress());
    expect(previewPattern(tree)).toEqual({ kind: 'checkerboard', heading: 45 });
    expect(await AsyncStorage.getItem(PATTERN_PLAN_KEY)).toBeNull();
    expect(navigation.goBack).not.toHaveBeenCalled();

    await act(async () => saveButton(tree).props.onPress());
    expect(JSON.parse((await AsyncStorage.getItem(PATTERN_PLAN_KEY))!)).toEqual({
      version: 1,
      plan: { kind: 'checkerboard', heading: 45 },
    });
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('a failed save alerts and stays open', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const setItem = jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const tree = await renderPlanner();
    await act(async () => saveButton(tree).props.onPress());
    expect(alert).toHaveBeenCalledWith('Could not save your pattern', 'Please try again.');
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(saveButton(tree).props.disabled).toBe(false);
    alert.mockRestore();
    setItem.mockRestore();
    warn.mockRestore();
  });

  it('with no drawable zone, asks to draw the lawn', async () => {
    propertyRepository.getOrCreateDefault.mockResolvedValue(property([zone([[0, 0]])]));
    const tree = await renderPlanner();
    expect(json(tree)).toContain('"Draw your lawn to plan a pattern."');
    expect(tree.root.findAllByType(LawnArt)).toHaveLength(0);
    const draw = tree.root.findAll(
      (n) => n.props.label === 'Draw your lawn' && typeof n.props.onPress === 'function',
    )[0];
    await act(async () => draw.props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('LawnDraw', {
      propertyId: 'p1',
      mode: 'create',
    });
  });

  it('a failed read shows the error state', async () => {
    propertyRepository.getOrCreateDefault.mockRejectedValue(new Error('read'));
    const tree = await renderPlanner();
    expect(tree.root.findAllByType(LawnArt)).toHaveLength(0);
    expect(json(tree)).toMatch(/Try again|Retry/);
  });
});
