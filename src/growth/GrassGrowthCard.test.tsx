import { Alert } from 'react-native';
import { Circle } from 'react-native-svg';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import GrassGrowthCard from './GrassGrowthCard';
import { GROWTH_INFO_BODY, GROWTH_INFO_TITLE, type GrowthCardModel } from './growthCardModel';

const base: GrowthCardModel = {
  since: 'since Dec 5',
  count: '4.8',
  countMuted: false,
  meter: null,
  status: null,
  next: null,
  curve: null,
  dormant: false,
  updated: null,
};
const CURVE = {
  values: [0, 1, 2, 3, 4, 5],
  todayIndex: 3,
  usual: 4.5,
  startLabel: 'Last mow',
  endLabel: 'Fri',
};

function render(model: GrowthCardModel) {
  const handlers = { onOpenLawn: jest.fn(), onDrawLawn: jest.fn(), onRetry: jest.fn() };
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<GrassGrowthCard model={model} {...handlers} />);
  });
  return { tree, ...handlers };
}
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => (n.type as unknown) === 'Text').map((n) => [n.props.children].flat().join(''));

beforeEach(() => jest.spyOn(Alert, 'alert').mockImplementation(() => {}));
afterEach(() => jest.restoreAllMocks());

describe('GrassGrowthCard', () => {
  it('shows the label, since, the count, and the info Alert', () => {
    const { tree } = render({ ...base, meter: { kind: 'bar', fraction: 0.5 } });
    expect(texts(tree)).toEqual(expect.arrayContaining(['Grass growth', 'since Dec 5', '4.8', 'growing days']));
    act(() => tree.root.findByProps({ accessibilityLabel: 'About growing days' }).props.onPress());
    expect(Alert.alert).toHaveBeenCalledWith(GROWTH_INFO_TITLE, GROWTH_INFO_BODY);
    expect(tree.root.findByProps({ testID: 'growth-bar' }).props.accessibilityValue.now).toBe(50);
  });

  it('the Learning gate carries the status line', () => {
    const { tree } = render({
      ...base,
      meter: { kind: 'gate', done: 1 },
      status: { kind: 'text', text: 'Log 2 more mows to learn your pace', tone: 'secondary' },
    });
    expect(tree.root.findAllByProps({ testID: 'progress-gate' }).length).toBeGreaterThan(0);
    expect(texts(tree)).toEqual(expect.arrayContaining(['1 of 3', 'Log 2 more mows to learn your pace']));
  });

  it('links open the Lawn tab or lawn drawing, and Try again retries', () => {
    const lawn = render({ ...base, count: null, status: { kind: 'link', text: 'Set a grass type to see grass growth', to: 'lawn' } });
    act(() => lawn.tree.root.findByProps({ accessibilityRole: 'link' }).props.onPress());
    expect(lawn.onOpenLawn).toHaveBeenCalled();

    const draw = render({ ...base, count: null, status: { kind: 'link', text: 'Draw your lawn to see grass growth', to: 'drawLawn' } });
    act(() => draw.tree.root.findByProps({ accessibilityRole: 'link' }).props.onPress());
    expect(draw.onDrawLawn).toHaveBeenCalled();

    const retry = render({ ...base, count: null, status: { kind: 'retry', text: 'Could not load the weather.' } });
    expect(texts(retry.tree)).toEqual(expect.arrayContaining(['Could not load the weather.', 'Try again']));
    act(() => retry.tree.root.findByProps({ accessibilityLabel: 'Try again' }).props.onPress());
    expect(retry.onRetry).toHaveBeenCalled();
  });

  it('hides the count row when there is no count', () => {
    const { tree } = render({ ...base, count: null });
    expect(texts(tree)).not.toContain('growing days');
  });

  it('with a due answer: Next mow, the day, your usual, and the curve', () => {
    const { tree } = render({
      ...base,
      since: 'since Jul 13',
      count: '3.0',
      next: { word: 'Friday', usual: '4.5', line: '3.0 growing days since Jul 13' },
      curve: CURVE,
      updated: 'Updated Jul 14',
    });
    expect(texts(tree)).toEqual(
      expect.arrayContaining([
        'Next mow',
        'Friday',
        'Your usual',
        '4.5 growing days',
        'Last mow',
        'Fri',
        '3.0 growing days since Jul 13',
        'Updated Jul 14',
      ]),
    );
    expect(texts(tree)).not.toContain('Grass growth');
    const summary = tree.root.findAll(
      (n) => typeof n.type === 'string' && n.props.accessible === true && n.props.accessibilityLabel,
    );
    expect(summary.map((n) => n.props.accessibilityLabel)).toContain(
      'Next mow Friday. 3.0 growing days since Jul 13. Your usual 4.5 growing days. Updated Jul 14',
    );
    // The curve draws once it knows its width.
    const curve = tree.root.findByProps({ testID: 'growth-curve' });
    act(() => curve.props.onLayout({ nativeEvent: { layout: { width: 300, height: 112 } } }));
    expect(tree.root.findAllByType(Circle).length).toBe(2);
    // The info glyph is still there.
    act(() => tree.root.findByProps({ accessibilityLabel: 'About growing days' }).props.onPress());
    expect(Alert.alert).toHaveBeenCalled();
  });

  it('2+ weeks has no curve', () => {
    const { tree } = render({ ...base, next: { word: '2+ weeks', usual: '4.0', line: '1.0 growing days since Dec 5' } });
    expect(texts(tree)).toContain('2+ weeks');
    expect(tree.root.findAllByProps({ testID: 'growth-curve' })).toHaveLength(0);
  });

  it('dormant: Dormant and the count, no curve, and the updated line', () => {
    const { tree } = render({ ...base, dormant: true, count: '26.0', since: 'since Sep 25', updated: 'Updated Dec 5' });
    expect(texts(tree)).toEqual(
      expect.arrayContaining(['Grass growth', 'Dormant', '26.0 growing days since Sep 25', 'Updated Dec 5']),
    );
    expect(tree.root.findAllByProps({ testID: 'growth-curve' })).toHaveLength(0);
  });
});
