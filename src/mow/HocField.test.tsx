import { Alert } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import HocField from './HocField';
import { HOC_GUIDANCE_TITLE } from './hocGuidance';

function render(node: React.ReactElement): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(node);
  });
  return tree;
}

/** Text content under a node. */
function texts(node: ReturnType<ReactTestRenderer['root']['findByProps']>): string[] {
  return node
    .findAll((n) => (n.type as unknown) === 'Text')
    .map((n) => String(n.props.children));
}

describe('HocField', () => {
  it('shows the outline Set pill when unset, with no stepper and no "(optional)"', () => {
    const tree = render(<HocField value={undefined} onChange={() => {}} />);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('Height of cut');
    expect(json).not.toContain('optional');
    const set = tree.root.findByProps({ accessibilityLabel: 'Set height of cut' });
    expect(texts(set)).toEqual(['Set']);
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Increase height of cut' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Clear height of cut' })).toHaveLength(0);
  });

  it('shows a - / + stepper around the value when set, in ASCII', () => {
    const tree = render(<HocField value={0.75} onChange={() => {}} />);
    expect(texts(tree.root.findByProps({ accessibilityLabel: 'Decrease height of cut' }))).toEqual(['-']);
    expect(texts(tree.root.findByProps({ accessibilityLabel: 'Increase height of cut' }))).toEqual(['+']);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('0.75\\"');
    expect(/[^\x00-\x7F]/.test(json)).toBe(false);
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Set height of cut' })).toHaveLength(0);
  });

  it('seeds a default HOC when Set HOC is pressed', () => {
    const onChange = jest.fn();
    const tree = render(<HocField value={undefined} onChange={onChange} />);
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Set height of cut' }).props.onPress();
    });
    expect(onChange).toHaveBeenCalledWith(3);
  });

  it('renders the formatted value when set', () => {
    const tree = render(<HocField value={2.5} onChange={() => {}} />);
    // The value Text carries the formatted HOC as its accessibility label.
    expect(
      tree.root.findByProps({ accessibilityLabel: 'Height of cut 2.5"' }),
    ).toBeTruthy();
  });

  it('steps up and down by a quarter inch', () => {
    const onChange = jest.fn();
    const tree = render(<HocField value={2.5} onChange={onChange} />);
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Increase height of cut' }).props.onPress();
    });
    expect(onChange).toHaveBeenLastCalledWith(2.75);
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Decrease height of cut' }).props.onPress();
    });
    expect(onChange).toHaveBeenLastCalledWith(2.25);
  });

  it('clears back to unset', () => {
    const onChange = jest.fn();
    const tree = render(<HocField value={2.5} onChange={onChange} />);
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Clear height of cut' }).props.onPress();
    });
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('disables the increase stepper at the maximum', () => {
    const tree = render(<HocField value={4.5} onChange={() => {}} />);
    expect(
      tree.root.findByProps({ accessibilityLabel: 'Increase height of cut' }).props.disabled,
    ).toBe(true);
  });
});

describe('HocField — cut-height info affordance', () => {
  let alertSpy: jest.SpyInstance;
  beforeEach(() => {
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });
  afterEach(() => alertSpy.mockRestore());

  it('does not show guidance before the info icon is tapped', () => {
    render(<HocField value={undefined} onChange={() => {}} />);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('shows the cut-height guidance when the info icon is tapped', () => {
    const tree = render(<HocField value={2.5} onChange={() => {}} />);
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'About height of cut' }).props.onPress();
    });
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    const [title, body] = (Alert.alert as jest.Mock).mock.calls[0];
    expect(title).toBe(HOC_GUIDANCE_TITLE);
    // The actual educational copy, not just that a call happened.
    expect(body).toContain('vary by brand and model');
    expect(body).toContain('never cut more than 1/3');
  });

  it('the info affordance is an ASCII i', () => {
    const tree = render(<HocField value={undefined} onChange={() => {}} />);
    expect(texts(tree.root.findByProps({ accessibilityLabel: 'About height of cut' }))).toEqual(['i']);
  });

  it('tapping the info icon never calls onChange (no disruption to value/seeding)', () => {
    const onChange = jest.fn();
    const tree = render(<HocField value={undefined} onChange={onChange} />);
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'About height of cut' }).props.onPress();
    });
    expect(onChange).not.toHaveBeenCalled();
  });
});
