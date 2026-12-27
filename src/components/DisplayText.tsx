import { Text, type StyleProp, type TextStyle } from 'react-native';
import { colors } from '../theme';
import { DISPLAY_FONT_FAMILY, isDisplayFontAvailable } from '../theme/displayFont';

type Props = {
  children: string;
  /** One of the display sizes in `typography` (heroSeason ... heroStat). */
  size: number;
  color?: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
};

/** Dynamic Type stops here on display sizes, so a big number never wraps. */
export const DISPLAY_MAX_FONT_SCALE = 1.2;

/**
 * The slanted display face (bold Home, D-131): for numbers the user earned and
 * the one-word answers on Home, never labels, buttons, body text or headers.
 * One line, shrinking to fit. The file is already heavy and slanted, so it
 * sets no `fontWeight` or `fontStyle` (iOS would look for a face that does not
 * exist). Line height 1.15 and right padding of 0.08 em keep the slant from
 * clipping. If the font did not load, the system font at 800 italic stands in.
 */
export default function DisplayText({ children, size, color = colors.ink, style, testID }: Props) {
  const face: TextStyle = isDisplayFontAvailable()
    ? { fontFamily: DISPLAY_FONT_FAMILY }
    : { fontWeight: '800', fontStyle: 'italic' };
  return (
    <Text
      testID={testID}
      numberOfLines={1}
      adjustsFontSizeToFit
      maxFontSizeMultiplier={DISPLAY_MAX_FONT_SCALE}
      style={[
        face,
        {
          fontSize: size,
          lineHeight: Math.round(size * 1.15),
          letterSpacing: -0.025 * size,
          paddingRight: Math.round(size * 0.08),
          color,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
