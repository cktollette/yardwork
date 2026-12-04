import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import ProgressGate from './ProgressGate';

function render(done: number, total = 3): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <ProgressGate done={done} total={total} label={`${done} of ${total} mows`} hint="Log more." />,
    );
  });
  return tree;
}
const count = (tree: ReactTestRenderer, testID: string) =>
  tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === testID).length;

describe('ProgressGate', () => {
  it('fills one segment per step done and leaves the rest as track', () => {
    const tree = render(1);
    expect(count(tree, 'gate-segment-filled')).toBe(1);
    expect(count(tree, 'gate-segment')).toBe(2);
  });

  it('clamps to the threshold and to zero', () => {
    expect(count(render(7), 'gate-segment-filled')).toBe(3);
    expect(count(render(-2), 'gate-segment-filled')).toBe(0);
    expect(count(render(-2), 'gate-segment')).toBe(3);
  });

  it('shows where the user stands and what unlocks the stat', () => {
    const json = JSON.stringify(render(2).toJSON());
    expect(json).toContain('2 of 3 mows');
    expect(json).toContain('Log more.');
  });

  it('is a progress bar to a screen reader', () => {
    const bar = render(2).root.findAll((n) => n.props.accessibilityRole === 'progressbar')[0];
    expect(bar.props.accessibilityValue).toEqual({ min: 0, max: 3, now: 2 });
    expect(bar.props.accessibilityLabel).toBe('2 of 3 mows');
  });
});
