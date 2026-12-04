import { StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import LargeHeader from './LargeHeader';
import { typography } from '../theme';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }),
}));

function render(): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<LargeHeader title="Log" />);
  });
  return tree;
}

describe('LargeHeader', () => {
  it('renders the title as a 30 bold header', () => {
    const title = render().root.findByProps({ accessibilityRole: 'header' });
    expect(title.props.children).toBe('Log');
    const style = StyleSheet.flatten(title.props.style);
    expect(style.fontSize).toBe(typography.largeTitle);
    expect(style.fontWeight).toBe('700');
  });

  it('starts below the status bar', () => {
    const json = render().toJSON() as unknown as { props: { style: never } };
    expect(StyleSheet.flatten(json.props.style)).toMatchObject({ paddingTop: 59 + 16 });
  });
});
