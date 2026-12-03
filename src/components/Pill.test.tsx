import { StyleSheet, Text, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Pill from './Pill';
import { colors } from '../theme';

function render(node: React.ReactElement): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(node);
  });
  return tree;
}
const box = (t: ReactTestRenderer) => StyleSheet.flatten(t.root.findByType(View).props.style);
const text = (t: ReactTestRenderer) => StyleSheet.flatten(t.root.findByType(Text).props.style);

describe('Pill', () => {
  it('defaults to neutral: outline edge, ink 12 medium text, 9 x 4 padding', () => {
    const t = render(<Pill label="Mow to keep your streak" />);
    expect(JSON.stringify(t.toJSON())).toContain('Mow to keep your streak');
    expect(box(t)).toMatchObject({
      borderWidth: 1,
      borderColor: colors.outline,
      paddingHorizontal: 9,
      paddingVertical: 4,
    });
    expect(box(t).backgroundColor).toBeUndefined(); // outline, never filled
    expect(text(t)).toMatchObject({ fontSize: 12, fontWeight: '500', color: colors.ink });
  });

  it('positive tone takes a primary edge and primary text', () => {
    const t = render(<Pill label="Mowed this week" tone="positive" />);
    expect(box(t).borderColor).toBe(colors.primary);
    expect(text(t).color).toBe(colors.primary);
  });
});
