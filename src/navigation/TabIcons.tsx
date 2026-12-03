import Svg, { Circle, ClipPath, Defs, G, Path, Polygon, Rect } from 'react-native-svg';
import type { RootTabParamList } from '../mow/navigation';
import { colors } from '../theme';

/**
 * Filled 24 pt tab icons, hand-rolled with react-native-svg (no icon library).
 * Geometry is on a 24 x 24 grid and comes from the redesign spec's TabBar
 * component. Decorative: the tab itself carries the accessibility label.
 */

export const TAB_ICON_SIZE = 24;

type IconProps = {
  /** Fill color. Ignored by the Mow disc, which always wears its own colors. */
  color: string;
  size?: number;
};

function Frame({ size, children }: { size: number; children: React.ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      {children}
    </Svg>
  );
}

/** Home: a house. */
export function HomeIcon({ color, size = TAB_ICON_SIZE }: IconProps) {
  return (
    <Frame size={size}>
      <Path
        d="M11.3 2.7a1.1 1.1 0 0 1 1.4 0l8.4 7.3c.6.5.2 1.5-.6 1.5H19.5v7.6c0 .6-.5 1.1-1.1 1.1h-3.6v-5.4c0-.4-.3-.7-.7-.7H9.9c-.4 0-.7.3-.7.7v5.4H5.6c-.6 0-1.1-.5-1.1-1.1v-7.6H3.5c-.8 0-1.2-1-.6-1.5l8.4-7.3Z"
        fill={color}
      />
    </Frame>
  );
}

/** Profile: head circle + shoulders. */
export function ProfileIcon({ color, size = TAB_ICON_SIZE }: IconProps) {
  return (
    <Frame size={size}>
      <Circle cx={12} cy={7.5} r={4} fill={color} />
      <Path
        d="M4 20.2C4 16.3 7.6 14 12 14s8 2.3 8 6.2c0 .5-.4.8-.8.8H4.8C4.4 21 4 20.7 4 20.2Z"
        fill={color}
      />
    </Frame>
  );
}

const MOW_CLIP_ID = 'tab-icon-mow-disc';

/**
 * Mow: a `primary` disc with two diagonal `stripeLight` mowing stripes clipped
 * to it. It is the brand's own mark for the action, so it keeps these colors
 * whether or not the tab is active.
 */
export function MowIcon({ size = TAB_ICON_SIZE }: Partial<IconProps>) {
  return (
    <Frame size={size}>
      <Defs>
        <ClipPath id={MOW_CLIP_ID}>
          <Circle cx={12} cy={12} r={10} />
        </ClipPath>
      </Defs>
      <Circle cx={12} cy={12} r={10} fill={colors.primary} />
      <G clipPath={`url(#${MOW_CLIP_ID})`}>
        <Path d="M9 0 L13 0 L1 24 L-3 24 Z" fill={colors.stripeLight} />
        <Path d="M19 0 L23 0 L11 24 L7 24 Z" fill={colors.stripeLight} />
      </G>
    </Frame>
  );
}

/** Log: two stacked rounded cards. */
export function LogIcon({ color, size = TAB_ICON_SIZE }: IconProps) {
  return (
    <Frame size={size}>
      <Rect x={3} y={3.5} width={18} height={7.5} rx={2.2} fill={color} />
      <Rect x={3} y={13} width={18} height={7.5} rx={2.2} fill={color} />
    </Frame>
  );
}

/** Lawn: an irregular five-point lot outline, corners eased by a round join. */
export function LawnIcon({ color, size = TAB_ICON_SIZE }: IconProps) {
  return (
    <Frame size={size}>
      <Polygon
        points="4.5,7 14,3.5 20.5,9 18,20 6,18.5"
        fill={color}
        stroke={color}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    </Frame>
  );
}

/** The icon for a tab route, by name. */
export function TabIcon({
  name,
  color,
  size,
}: IconProps & { name: keyof RootTabParamList }) {
  switch (name) {
    case 'Home':
      return <HomeIcon color={color} size={size} />;
    case 'Profile':
      return <ProfileIcon color={color} size={size} />;
    case 'Mow':
      return <MowIcon size={size} />;
    case 'Log':
      return <LogIcon color={color} size={size} />;
    case 'Lawn':
      return <LawnIcon color={color} size={size} />;
  }
}
