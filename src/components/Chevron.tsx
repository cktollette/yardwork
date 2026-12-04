import Svg, { Path } from 'react-native-svg';
import { colors } from '../theme';

type Props = {
  size?: number;
  color?: string;
};

/**
 * The trailing chevron on a row that opens something (Profile list, the Lawn
 * garage row, a sheet's picker fields). Decorative: the row carries the label.
 */
export default function Chevron({ size = 16, color = colors.textSecondary }: Props) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      testID="chevron"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path
        d="M6 3l5 5-5 5"
        fill="none"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
