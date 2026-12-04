import { StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { colors } from '../theme';
import ListRow from './ListRow';

function render(node: React.ReactElement): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(node);
  });
  return tree;
}
const row = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => typeof n.props.style === 'function')[0];

describe('ListRow', () => {
  it('shows the title, the subtitle, and a decorative chevron', () => {
    const tree = render(<ListRow title="Garage" subtitle="3 pieces" onPress={jest.fn()} />);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('Garage');
    expect(json).toContain('3 pieces');
    const chevron = tree.root.findAll(
      (n) => typeof n.type === 'string' && n.props.testID === 'chevron',
    )[0];
    expect(chevron.props.accessibilityElementsHidden).toBe(true);
  });

  it('is one button named by its title, with the subtitle as the hint', () => {
    const onPress = jest.fn();
    const tree = render(<ListRow title="Garage" subtitle="3 pieces" onPress={onPress} />);
    expect(row(tree).props).toMatchObject({
      accessibilityRole: 'button',
      accessibilityLabel: 'Garage',
      accessibilityHint: '3 pieces',
    });
    act(() => row(tree).props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('draws a hairline above only when divided', () => {
    const style = (tree: ReactTestRenderer) =>
      StyleSheet.flatten(row(tree).props.style({ pressed: false }));
    expect(
      style(render(<ListRow title="A" subtitle="b" onPress={jest.fn()} />)).borderTopWidth,
    ).toBeUndefined();
    expect(
      style(render(<ListRow title="A" subtitle="b" onPress={jest.fn()} divided />)),
    ).toMatchObject({ borderTopWidth: 1, borderTopColor: colors.hairlineOnSurface });
  });

  it('dims while pressed', () => {
    const tree = render(<ListRow title="A" subtitle="b" onPress={jest.fn()} />);
    expect(StyleSheet.flatten(row(tree).props.style({ pressed: true })).opacity).toBe(0.7);
  });
});
