import { StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Eyebrow from './Eyebrow';
import { colors } from '../theme';

describe('Eyebrow', () => {
  it('renders 13 regular uppercase textSecondary with letterSpacing 1', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<Eyebrow>LAST MOW</Eyebrow>);
    });
    const text = tree.root.findByType(Text);
    expect(text.props.children).toBe('LAST MOW');
    expect(StyleSheet.flatten(text.props.style)).toMatchObject({
      fontSize: 13,
      fontWeight: '400',
      textTransform: 'uppercase',
      letterSpacing: 1,
      color: colors.textSecondary,
    });
  });

  it('merges a style override', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<Eyebrow style={{ marginBottom: 8 }}>ALL TIME</Eyebrow>);
    });
    const style = StyleSheet.flatten(tree.root.findByType(Text).props.style);
    expect(style.marginBottom).toBe(8);
    expect(style.letterSpacing).toBe(1);
  });
});
