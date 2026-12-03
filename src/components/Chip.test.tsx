import { StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Chip from './Chip';
import { colors } from '../theme';

function render(node: React.ReactElement): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(node);
  });
  return tree;
}
// The Pressable is the first node carrying the role (findByProps stops there).
const pressable = (t: ReactTestRenderer) => t.root.findByProps({ accessibilityRole: 'button' });
const box = (t: ReactTestRenderer, pressed = false) =>
  StyleSheet.flatten(pressable(t).props.style({ pressed }));
const text = (t: ReactTestRenderer) =>
  StyleSheet.flatten(
    t.root.findAll((n) => (n.type as unknown) === 'Text')[0].props.style,
  );

describe('Chip', () => {
  it('unselected is the outline style: 1px outline edge, ink 14 medium, 14 x 8 padding', () => {
    const t = render(<Chip label="Trim" selected={false} onPress={() => {}} />);
    expect(JSON.stringify(t.toJSON())).toContain('Trim');
    expect(box(t)).toMatchObject({
      borderWidth: 1,
      borderColor: colors.outline,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
    });
    expect(box(t).backgroundColor).toBeUndefined();
    expect(text(t)).toMatchObject({ fontSize: 14, fontWeight: '500', color: colors.ink });
  });

  it('selected fills with primary and takes white text', () => {
    const t = render(<Chip label="Mow" selected onPress={() => {}} />);
    expect(box(t)).toMatchObject({
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    });
    expect(text(t).color).toBe(colors.textOnColor);
  });

  it('is a button that reports its selected state and defaults its label', () => {
    const on = render(<Chip label="Mow" selected onPress={() => {}} />);
    expect(pressable(on).props).toMatchObject({
      accessibilityRole: 'button',
      accessibilityLabel: 'Mow',
      accessibilityState: { selected: true, disabled: false },
    });
    const off = render(
      <Chip label="8a" selected={false} onPress={() => {}} accessibilityLabel="Zone 8a" />,
    );
    expect(pressable(off).props.accessibilityLabel).toBe('Zone 8a');
    expect(pressable(off).props.accessibilityState.selected).toBe(false);
  });

  it('role checkbox reports checked instead of selected (multi-select chips)', () => {
    const find = (t: ReactTestRenderer) => t.root.findByProps({ accessibilityRole: 'checkbox' });
    const on = render(<Chip label="Mow" selected onPress={() => {}} role="checkbox" />);
    expect(find(on).props.accessibilityState).toEqual({ checked: true, disabled: false });
    const off = render(<Chip label="Trim" selected={false} onPress={() => {}} role="checkbox" disabled />);
    expect(find(off).props.accessibilityState).toEqual({ checked: false, disabled: true });
  });

  it('calls onPress when pressed', () => {
    const onPress = jest.fn();
    const t = render(<Chip label="Edge" selected={false} onPress={onPress} />);
    act(() => pressable(t).props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('disabled blocks the press and dims', () => {
    const t = render(<Chip label="Front" selected onPress={() => {}} disabled />);
    expect(pressable(t).props.disabled).toBe(true);
    expect(pressable(t).props.accessibilityState.disabled).toBe(true);
    expect(box(t).opacity).toBe(0.5);
  });
});
