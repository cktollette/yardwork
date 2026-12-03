import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { JobPicker, LeafMethodPicker } from './JobPicker';

function render(node: React.ReactElement): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(node);
  });
  return tree;
}
const chip = (tree: ReactTestRenderer, accessibilityLabel: string) =>
  // The pressable itself (it carries the state), not the Chip wrapping it.
  tree.root.find(
    (n) =>
      n.props.accessibilityLabel === accessibilityLabel &&
      n.props.accessibilityState !== undefined,
  );

describe('JobPicker', () => {
  it('shows Mow and Leaf cleanup with exactly the chosen one selected', () => {
    const tree = render(<JobPicker selected="mow" onChange={() => {}} />);
    expect(chip(tree, 'Job: Mow').props.accessibilityState.selected).toBe(true);
    expect(chip(tree, 'Job: Leaf cleanup').props.accessibilityState.selected).toBe(false);
  });

  it('reports the other job when it is pressed', () => {
    const onChange = jest.fn();
    const tree = render(<JobPicker selected="mow" onChange={onChange} />);
    act(() => chip(tree, 'Job: Leaf cleanup').props.onPress());
    expect(onChange).toHaveBeenCalledWith('leaf_cleanup');
  });

  it('pressing the chosen job does nothing: one is always chosen', () => {
    const onChange = jest.fn();
    const tree = render(<JobPicker selected="leaf_cleanup" onChange={onChange} />);
    act(() => chip(tree, 'Job: Leaf cleanup').props.onPress());
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('LeafMethodPicker', () => {
  it('renders the three methods as checkboxes reflecting the selection', () => {
    const tree = render(<LeafMethodPicker selected={['blower']} onToggle={() => {}} />);
    expect(chip(tree, 'Sweeper').props.accessibilityState.checked).toBe(false);
    expect(chip(tree, 'Blower').props.accessibilityState.checked).toBe(true);
    expect(chip(tree, 'Mulching mower').props.accessibilityState.checked).toBe(false);
  });

  it('fires onToggle with the enum value of the pressed chip', () => {
    const onToggle = jest.fn();
    const tree = render(<LeafMethodPicker selected={[]} onToggle={onToggle} />);
    act(() => chip(tree, 'Mulching mower').props.onPress());
    expect(onToggle).toHaveBeenCalledWith('mulching_mower');
  });
});
