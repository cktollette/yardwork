import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Button, { type ButtonVariant } from './Button';

import { StyleSheet } from 'react-native';
import { colors, radii } from '../theme';

const VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'text', 'pill', 'destructive'];

/** Resolved container style of the button at rest (not pressed). */
function restStyle(tree: ReactTestRenderer) {
  const pressable = tree.root.findByProps({ accessibilityRole: 'button' });
  return StyleSheet.flatten(pressable.props.style({ pressed: false }));
}
function labelStyle(tree: ReactTestRenderer, label: string) {
  const text = tree.root.findAll(
    (n) => (n.type as unknown) === 'Text' && n.props.children === label,
  )[0];
  return StyleSheet.flatten(text.props.style);
}
function renderButton(variant: ButtonVariant): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<Button label="Go" variant={variant} onPress={() => {}} />);
  });
  return tree;
}

describe('Button', () => {
  it('renders its label for each variant', () => {
    for (const variant of VARIANTS) {
      let tree!: ReactTestRenderer;
      act(() => {
        tree = create(
          <Button label={`Go ${variant}`} variant={variant} onPress={() => {}} />,
        );
      });
      expect(JSON.stringify(tree.toJSON())).toContain(`Go ${variant}`);
    }
  });

  it('calls onPress when pressed', () => {
    const onPress = jest.fn();
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<Button label="Tap" variant="primary" onPress={onPress} />);
    });
    act(() => {
      tree.root.findByProps({ accessibilityRole: 'button' }).props.onPress();
    });
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('marks the pressable disabled when disabled', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <Button label="Nope" variant="primary" disabled onPress={() => {}} />,
      );
    });
    expect(
      tree.root.findByProps({ accessibilityRole: 'button' }).props.disabled,
    ).toBe(true);
  });

  it('primary is a 50 tall, radius-10 primary fill with a 16 semibold white label', () => {
    const tree = renderButton('primary');
    expect(restStyle(tree)).toMatchObject({
      height: 50,
      borderRadius: radii.md,
      backgroundColor: colors.primary,
    });
    expect(labelStyle(tree, 'Go')).toMatchObject({
      fontSize: 16,
      fontWeight: '600',
      color: colors.textOnColor,
    });
  });

  it('secondary is a surface fill with a 1px outline edge and ink text', () => {
    const tree = renderButton('secondary');
    expect(restStyle(tree)).toMatchObject({
      height: 50,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.outline,
    });
    expect(labelStyle(tree, 'Go').color).toBe(colors.ink);
  });

  it('text has no fill and a textSecondary label', () => {
    const tree = renderButton('text');
    expect(restStyle(tree).backgroundColor).toBeUndefined();
    expect(labelStyle(tree, 'Go').color).toBe(colors.textSecondary);
  });

  it('legacy pill and destructive keep the old pill shape', () => {
    expect(restStyle(renderButton('pill')).borderRadius).toBe(radii.pill);
    const destructive = restStyle(renderButton('destructive'));
    expect(destructive.borderRadius).toBe(radii.pill);
    expect(destructive.backgroundColor).toBe(colors.destructive);
  });
});
