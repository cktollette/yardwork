import { StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { setDisplayFontAvailable } from '../theme/displayFont';
import DisplayText, { DISPLAY_MAX_FONT_SCALE } from './DisplayText';

const styleOf = (size: number) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<DisplayText size={size}>42:18</DisplayText>);
  });
  const text = tree.root.findByType(require('react-native').Text);
  return { props: text.props, style: StyleSheet.flatten(text.props.style) };
};

afterEach(() => setDisplayFontAvailable(false));

describe('DisplayText (D-131)', () => {
  it('uses the loaded family with no weight or style, and the slant-safe box', () => {
    setDisplayFontAvailable(true);
    const { props, style } = styleOf(40);
    expect(style.fontFamily).toBe('KlippaDisplay');
    expect(style.fontWeight).toBeUndefined();
    expect(style.fontStyle).toBeUndefined();
    expect(style.lineHeight).toBe(46);
    expect(style.letterSpacing).toBeCloseTo(-1);
    expect(style.paddingRight).toBe(3);
    expect(props.numberOfLines).toBe(1);
    expect(props.adjustsFontSizeToFit).toBe(true);
    expect(props.maxFontSizeMultiplier).toBe(DISPLAY_MAX_FONT_SCALE);
  });

  it('falls back to the system font at 800 italic when the font did not load', () => {
    const { style } = styleOf(40);
    expect(style.fontFamily).toBeUndefined();
    expect(style.fontWeight).toBe('800');
    expect(style.fontStyle).toBe('italic');
  });
});
