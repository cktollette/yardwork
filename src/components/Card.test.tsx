import { StyleSheet, Text, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Card from './Card';
import { colors } from '../theme';

describe('Card', () => {
  it('renders its children', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <Card>
          <Text>Inside the card</Text>
        </Card>,
      );
    });
    expect(JSON.stringify(tree.toJSON())).toContain('Inside the card');
  });

  it('accepts a style override without dropping children', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <Card style={{ margin: 8 }}>
          <Text>Styled child</Text>
        </Card>,
      );
    });
    expect(JSON.stringify(tree.toJSON())).toContain('Styled child');
  });

  it('is a borderless, shadowless surface plane: radius 12, padding 20', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <Card>
          <Text>Plane</Text>
        </Card>,
      );
    });
    const style = StyleSheet.flatten(tree.root.findByType(View).props.style);
    expect(style).toMatchObject({
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 20,
    });
    expect(style.borderWidth).toBeUndefined();
    expect(style.borderColor).toBeUndefined();
    expect(style.shadowOpacity).toBeUndefined();
    expect(style.elevation).toBeUndefined();
  });
});
