import { Pressable, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '../theme';

const GLYPH = 24;

/** The close `x` of the album's dark screens, as on the camera: 24, white, 44 pt to tap. */
export function CloseButton({
  label,
  onPress,
  testID,
  color = colors.textOnColor,
}: {
  label: string;
  onPress: () => void;
  testID?: string;
  /** White on the dark chrome; `ink` over a light ErrorState. */
  color?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [styles.close, pressed && styles.pressed]}
      testID={testID}
    >
      <Svg
        width={GLYPH}
        height={GLYPH}
        viewBox="0 0 24 24"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Path
          d="M5 5l14 14M19 5L5 19"
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
        />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
