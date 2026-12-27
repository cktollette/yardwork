import { StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { colors } from '../theme';
import SeasonCard from './SeasonCard';

const model = (bars: number[], trimmedLabel: string | null = null) => ({
  title: '2027 season',
  count: String(bars.length),
  unit: 'mows',
  hours: { value: '3.2', label: 'hours' },
  bars,
  trimmedLabel,
});
const render = (m: ReturnType<typeof model>) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<SeasonCard model={m} onOpen={jest.fn()} />);
  });
  return tree;
};
const bars = (tree: ReactTestRenderer) =>
  tree.root
    .findAll((n) => typeof n.type === 'string' && /^season-bar/.test(n.props.testID ?? ''))
    .map((n) => StyleSheet.flatten(n.props.style));

describe('SeasonCard (D-131)', () => {
  it('alternates the bar colors, the latest in seasonBarLatest, full height 96', () => {
    const tree = render(model([1, 0.5, 0.2, 0.75]));
    const styles = bars(tree);
    expect(styles.map((s) => s.backgroundColor)).toEqual([
      colors.seasonBar,
      colors.seasonBarAlt,
      colors.seasonBar,
      colors.seasonBarLatest,
    ]);
    expect(styles[0].height).toBe(96);
    expect(styles[2].height).toBe(19);
  });

  it('shows the trimmed label only when older mows were left out', () => {
    const json = (t: ReactTestRenderer) => JSON.stringify(t.toJSON());
    expect(json(render(model([1], 'Last 24 mows')))).toContain('Last 24 mows');
    expect(json(render(model([1])))).not.toContain('Last 24');
  });
});
