import { Alert } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import GrassGrowthCard from './GrassGrowthCard';
import { GROWTH_INFO_BODY, GROWTH_INFO_TITLE, type GrowthCardModel } from './growthCardModel';

const base: GrowthCardModel = { since: 'since Dec 5', count: '4.8', countMuted: false, meter: null, status: null };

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
  it('shows the eyebrow, since, the count, and the info Alert', () => {
    const { tree } = render({ ...base, meter: { kind: 'bar', fraction: 0.5 } });
    expect(texts(tree)).toEqual(expect.arrayContaining(['GRASS GROWTH', 'since Dec 5', '4.8', 'growing days']));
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
});
