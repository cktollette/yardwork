import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import BagsField from './BagsField';

function render(node: React.ReactElement): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(node);
  });
  return tree;
}

describe('BagsField', () => {
  it('shows the outline Add pill when unset, with no stepper and no "(optional)"', () => {
    const tree = render(<BagsField value={undefined} onChange={() => {}} />);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('Clippings bags');
    expect(json).not.toContain('optional');
    const add = tree.root.findByProps({ accessibilityLabel: 'Add clippings bags' });
    expect(
      add.findAll((n) => (n.type as unknown) === 'Text').map((n) => n.props.children),
    ).toEqual(['Add']);
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Increase clippings bags' })).toHaveLength(0);
  });

  it('becomes an ASCII - / + stepper with Clear once set', () => {
    const tree = render(<BagsField value={2} onChange={() => {}} />);
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Add clippings bags' })).toHaveLength(0);
    expect(tree.root.findByProps({ accessibilityLabel: 'Clear clippings bags' })).toBeTruthy();
    expect(/[^\x00-\x7F]/.test(JSON.stringify(tree.toJSON()))).toBe(false);
  });

  it('seeds BAGS_DEFAULT (1) on tap when no seed is given', () => {
    const onChange = jest.fn();
    const tree = render(<BagsField value={undefined} onChange={onChange} />);
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Add clippings bags' }).props.onPress();
    });
    expect(onChange).toHaveBeenCalledWith(1);
  });

  it('seeds the provided seed value on tap', () => {
    const onChange = jest.fn();
    const tree = render(<BagsField value={undefined} seed={4} onChange={onChange} />);
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Add clippings bags' }).props.onPress();
    });
    expect(onChange).toHaveBeenCalledWith(4);
  });

  it('seeds 0 on tap when the seed is 0 (nullish, not falsy)', () => {
    const onChange = jest.fn();
    const tree = render(<BagsField value={undefined} seed={0} onChange={onChange} />);
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Add clippings bags' }).props.onPress();
    });
    expect(onChange).toHaveBeenCalledWith(0);
  });

  it('renders the count and its label when set', () => {
    const tree = render(<BagsField value={3} onChange={() => {}} />);
    expect(
      tree.root.findByProps({ accessibilityLabel: 'Clippings bags 3 bags' }),
    ).toBeTruthy();
  });

  it('steps up and down by one bag', () => {
    const onChange = jest.fn();
    const tree = render(<BagsField value={3} onChange={onChange} />);
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Increase clippings bags' }).props.onPress();
    });
    expect(onChange).toHaveBeenLastCalledWith(4);
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Decrease clippings bags' }).props.onPress();
    });
    expect(onChange).toHaveBeenLastCalledWith(2);
  });

  it('clears back to unset', () => {
    const onChange = jest.fn();
    const tree = render(<BagsField value={3} onChange={onChange} />);
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Clear clippings bags' }).props.onPress();
    });
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('disables the decrease stepper at zero (floor), leaving increase enabled', () => {
    const tree = render(<BagsField value={0} onChange={() => {}} />);
    expect(
      tree.root.findByProps({ accessibilityLabel: 'Decrease clippings bags' }).props.disabled,
    ).toBe(true);
    expect(
      tree.root.findByProps({ accessibilityLabel: 'Increase clippings bags' }).props.disabled,
    ).toBe(false);
  });

  it('disables the increase stepper at the maximum', () => {
    const tree = render(<BagsField value={20} onChange={() => {}} />);
    expect(
      tree.root.findByProps({ accessibilityLabel: 'Increase clippings bags' }).props.disabled,
    ).toBe(true);
  });
});

describe('BagsField - leaf cleanup copy', () => {
  it('reads as leaf bags on a leaf cleanup, in the label and every control', () => {
    const unset = render(<BagsField value={undefined} onChange={() => {}} contents="leaves" />);
    expect(JSON.stringify(unset.toJSON())).toContain('Leaf bags');
    expect(JSON.stringify(unset.toJSON())).not.toContain('Clippings');
    expect(unset.root.findByProps({ accessibilityLabel: 'Add leaf bags' })).toBeTruthy();

    const set = render(<BagsField value={4} onChange={() => {}} contents="leaves" />);
    expect(set.root.findByProps({ accessibilityLabel: 'Increase leaf bags' })).toBeTruthy();
    expect(set.root.findByProps({ accessibilityLabel: 'Leaf bags 4 bags' })).toBeTruthy();
  });
});
