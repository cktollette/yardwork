import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import { colors } from '../theme';
import FirstMowSheet, {
  FIRST_MOW_SHEET_CONFIRM,
  FIRST_MOW_SHEET_LINES,
  FIRST_MOW_SHEET_SUB,
  FIRST_MOW_SHEET_TITLE,
} from './FirstMowSheet';

// No SafeAreaProvider here; give the sheet a home-indicator inset to clear.
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));

function render(visible: boolean, onDismiss = jest.fn()): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<FirstMowSheet visible={visible} onDismiss={onDismiss} />);
  });
  return tree;
}

it('pins the coaching copy: title, three steps, one button, ASCII only', () => {
  expect(FIRST_MOW_SHEET_TITLE).toBe('Your first mow');
  expect(FIRST_MOW_SHEET_LINES).toEqual([
    'Start the timer.',
    'Mow. Keep your phone or watch on you so Apple Health can count your steps.',
    'Tap Finish, then Save.',
  ]);
  expect(FIRST_MOW_SHEET_SUB).toBe('Three steps. We keep the time.');
  expect(FIRST_MOW_SHEET_CONFIRM).toBe('Got it');
  // No em dashes / non-ASCII in any user-facing string.
  for (const s of [
    FIRST_MOW_SHEET_TITLE,
    FIRST_MOW_SHEET_SUB,
    FIRST_MOW_SHEET_CONFIRM,
    ...FIRST_MOW_SHEET_LINES,
  ]) {
    expect(/[^\x00-\x7F]/.test(s)).toBe(false);
  }
});

it('renders the title, all three steps, and the button when visible', () => {
  const json = JSON.stringify(render(true).toJSON());
  expect(json).toContain(FIRST_MOW_SHEET_TITLE);
  expect(json).toContain(FIRST_MOW_SHEET_SUB);
  for (const line of FIRST_MOW_SHEET_LINES) expect(json).toContain(line);
  expect(json).toContain(FIRST_MOW_SHEET_CONFIRM);
});

it('"Got it" dismisses', () => {
  const onDismiss = jest.fn();
  const tree = render(true, onDismiss);
  act(() => {
    tree.root.findByProps({ accessibilityRole: 'button' }).props.onPress();
  });
  expect(onDismiss).toHaveBeenCalled();
});

it('is the spec Sheet: surface, top radius 24, a track grabber, anchored to the bottom over the scrim', () => {
  const tree = render(true);
  const host = (pred: (style: Record<string, unknown>) => boolean) =>
    tree.root.findAll(
      (n) => typeof n.type === 'string' && pred(StyleSheet.flatten(n.props.style) ?? {}),
    );
  const backdrop = host((s) => s.backgroundColor === colors.scrim);
  expect(backdrop).toHaveLength(1);
  expect(StyleSheet.flatten(backdrop[0].props.style).justifyContent).toBe('flex-end');

  const sheet = host((s) => s.borderTopLeftRadius === 24);
  expect(sheet).toHaveLength(1);
  expect(StyleSheet.flatten(sheet[0].props.style)).toMatchObject({
    backgroundColor: colors.surface,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingBottom: 24 + 34, // clears the home indicator
  });

  const grabber = tree.root.findAll(
    (n) => typeof n.type === 'string' && n.props.testID === 'sheet-grabber',
  );
  expect(StyleSheet.flatten(grabber[0].props.style)).toMatchObject({
    width: 36,
    height: 5,
    backgroundColor: colors.track,
  });
});

it('numbers each step in a 30pt primaryTint badge with a primary bold number', () => {
  const tree = render(true);
  const badges = tree.root.findAll(
    (n) =>
      typeof n.type === 'string' &&
      (StyleSheet.flatten(n.props.style) ?? {}).backgroundColor === colors.primaryTint,
  );
  expect(badges).toHaveLength(3);
  expect(StyleSheet.flatten(badges[0].props.style)).toMatchObject({ width: 30, height: 30 });
  const numbers = badges.map((b) => b.findAll((n) => (n.type as unknown) === 'Text')[0]);
  expect(numbers.map((n) => n.props.children)).toEqual([1, 2, 3]);
  expect(StyleSheet.flatten(numbers[0].props.style)).toMatchObject({
    color: colors.primary,
    fontWeight: '700',
  });
});
