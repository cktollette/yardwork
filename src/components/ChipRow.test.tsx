import {
  act,
  create,
  type ReactTestRenderer,
  type ReactTestRendererJSON,
} from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import { colors } from '../theme';
import ChipRow from './ChipRow';

const OPTIONS = ['Bermuda', 'Zoysia', 'Fescue'] as const;

function render(node: React.ReactElement): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(node);
  });
  return tree;
}

// The Chip element and its Pressable both carry the label; the Chip is first.
const chip = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAllByProps({ accessibilityLabel: label })[0];
// The Pressable inside it: the node whose style is the pressed-state function.
const pressable = (tree: ReactTestRenderer, label: string) =>
  tree.root
    .findAllByProps({ accessibilityLabel: label })
    .find((n) => typeof n.props.style === 'function')!;

describe('ChipRow', () => {
  it('renders every option and marks the selected one', () => {
    const tree = render(
      <ChipRow options={OPTIONS} selected="Zoysia" onChange={jest.fn()} />,
    );
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('Bermuda');
    expect(json).toContain('Zoysia');
    expect(json).toContain('Fescue');
    expect(pressable(tree, 'Zoysia').props.accessibilityState).toMatchObject({ selected: true });
    expect(pressable(tree, 'Bermuda').props.accessibilityState).toMatchObject({ selected: false });
  });

  it('draws each chip as the shared Chip: filled primary means chosen', () => {
    const tree = render(<ChipRow options={OPTIONS} selected="Zoysia" onChange={jest.fn()} />);
    const fill = (label: string) =>
      StyleSheet.flatten(pressable(tree, label).props.style({ pressed: false })).backgroundColor;
    expect(fill('Zoysia')).toBe(colors.primary);
    expect(fill('Bermuda')).toBeUndefined();
  });

  it('wraps by default and stays on one line when wrap is off', () => {
    const rowStyle = (t: ReactTestRenderer) =>
      StyleSheet.flatten((t.toJSON() as ReactTestRendererJSON).props.style) as {
        flexWrap?: string;
      };
    expect(rowStyle(render(<ChipRow options={OPTIONS} selected={undefined} onChange={jest.fn()} />)).flexWrap).toBe('wrap');
    expect(
      rowStyle(render(<ChipRow options={OPTIONS} selected={undefined} onChange={jest.fn()} wrap={false} />)).flexWrap,
    ).toBeUndefined();
  });

  it('a disabled row cannot be pressed', () => {
    const tree = render(<ChipRow options={OPTIONS} selected={undefined} onChange={jest.fn()} disabled />);
    expect(pressable(tree, 'Fescue').props.disabled).toBe(true);
  });

  it('selects an unselected chip on tap', () => {
    const onChange = jest.fn();
    const tree = render(<ChipRow options={OPTIONS} selected={undefined} onChange={onChange} />);
    act(() => {
      chip(tree, 'Fescue').props.onPress();
    });
    expect(onChange).toHaveBeenCalledWith('Fescue');
  });

  it('clears the selected chip on tap when clearable', () => {
    const onChange = jest.fn();
    const tree = render(
      <ChipRow options={OPTIONS} selected="Zoysia" onChange={onChange} clearable />,
    );
    act(() => {
      chip(tree, 'Zoysia').props.onPress();
    });
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('re-selects (does not clear) the selected chip when not clearable', () => {
    const onChange = jest.fn();
    const tree = render(<ChipRow options={OPTIONS} selected="Zoysia" onChange={onChange} />);
    act(() => {
      chip(tree, 'Zoysia').props.onPress();
    });
    expect(onChange).toHaveBeenCalledWith('Zoysia');
  });

  it('applies a custom accessibility label per chip', () => {
    const tree = render(
      <ChipRow
        options={OPTIONS}
        selected={undefined}
        onChange={jest.fn()}
        accessibilityLabel={(v) => `Grass ${v}`}
      />,
    );
    expect(chip(tree, 'Grass Bermuda')).toBeTruthy();
  });
});
