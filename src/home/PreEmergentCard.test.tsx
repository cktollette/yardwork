import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import PreEmergentCard from './PreEmergentCard';
import { preEmergentCardModel } from './preEmergentCard';

const at = (y: number, m: number, d: number) => new Date(y, m, d, 12).getTime();
const base = { zone: '8a', hasOpener: false, askedYear: null };
const render = (permission: 'granted' | 'undetermined', now: number) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <PreEmergentCard
        model={preEmergentCardModel({ ...base, permission, now })!}
        onOpenMow={jest.fn()}
        onRemind={jest.fn()}
      />,
    );
  });
  return tree;
};
const labels = (t: ReactTestRenderer) =>
  t.root
    .findAll((n) => typeof n.type === 'string' && n.props.accessible === true)
    .map((n) => n.props.accessibilityLabel);

describe('PreEmergentCard accessibility', () => {
  it('reads the facts as one element, with Remind me as its own button', () => {
    const l = labels(render('undetermined', at(2027, 0, 15)));
    expect(l).toContain(
      'Pre-emergent window. 45 days. Zone 8a, Opens Mar 1. Window Mar 1 - 25',
    );
    expect(l).toContain('Remind me');
  });

  it('says Reminder set when granted', () => {
    const l = labels(render('granted', at(2027, 0, 15)));
    expect(l.some((x) => x.endsWith('. Reminder set'))).toBe(true);
  });

  it('no today marker once the window has closed (it would clip at the edge)', () => {
    const t = render('undetermined', at(2027, 3, 1));
    expect(t.root.findAll((n) => n.props.testID === 'pre-emergent-today')).toHaveLength(0);
  });
});
