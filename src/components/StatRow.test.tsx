import { StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import StatRow, { type StatCell } from './StatRow';
import { colors } from '../theme';

function render(node: React.ReactElement): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(node);
  });
  return tree;
}
// Host nodes only (a testID prop is also visible on the composite wrapper).
const dividers = (t: ReactTestRenderer) =>
  t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'stat-row-divider');
const valueStyle = (t: ReactTestRenderer, value: string | number) =>
  StyleSheet.flatten(
    t.root.findAll(
      (n) => (n.type as unknown) === 'Text' && n.props.children === value,
    )[0].props.style,
  );

const THREE: StatCell[] = [
  { value: 12, label: 'mows' },
  { value: '8.5', label: 'hours' },
  { value: '74k', label: 'sq ft' },
];

describe('StatRow', () => {
  it('renders every cell value and label with one divider between neighbors', () => {
    const t = render(<StatRow cells={THREE} />);
    const json = JSON.stringify(t.toJSON());
    for (const text of ['12', '8.5', '74k', 'mows', 'hours', 'sq ft']) {
      expect(json).toContain(text);
    }
    expect(dividers(t)).toHaveLength(2);
  });

  it('is data-driven: a cell the caller leaves out is simply not rendered', () => {
    const t = render(<StatRow cells={THREE.slice(0, 2)} />);
    expect(JSON.stringify(t.toJSON())).not.toContain('sq ft');
    expect(dividers(t)).toHaveLength(1);

    const four = render(<StatRow cells={[...THREE, { value: '3.1', label: 'miles' }]} />);
    expect(dividers(four)).toHaveLength(3);
  });

  it('renders a lone cell with no divider and no dev warning', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const t = render(<StatRow cells={THREE.slice(0, 1)} />);
    expect(JSON.stringify(t.toJSON())).toContain('mows');
    expect(dividers(t)).toHaveLength(0);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('dividers are 1 x 34 and take the token for what the row sits on', () => {
    const onSurface = StyleSheet.flatten(dividers(render(<StatRow cells={THREE} />))[0].props.style);
    expect(onSurface).toMatchObject({
      width: 1,
      height: 34,
      backgroundColor: colors.hairlineOnSurface,
    });
    const onGround = StyleSheet.flatten(
      dividers(render(<StatRow cells={THREE} on="ground" />))[0].props.style,
    );
    expect(onGround.backgroundColor).toBe(colors.hairlineOnGround);
  });

  it('values are semibold ink at statValue by default and honor valueSize', () => {
    expect(valueStyle(render(<StatRow cells={THREE} />), 12)).toMatchObject({
      fontSize: 22,
      fontWeight: '600',
      color: colors.ink,
    });
    expect(valueStyle(render(<StatRow cells={THREE} valueSize={20} />), 12).fontSize).toBe(20);
  });

  it('a muted cell renders its value in textMuted', () => {
    const t = render(
      <StatRow cells={[THREE[0], THREE[1], { value: '--', label: 'sq ft', muted: true }]} />,
    );
    expect(valueStyle(t, '--').color).toBe(colors.textMuted);
    expect(valueStyle(t, 12).color).toBe(colors.ink);
  });
});
