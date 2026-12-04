import { StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { colors } from '../theme';
import LawnAvatar from './LawnAvatar';
import type { LawnArtZone } from './lawnArtGeometry';

const square = (id: string, lon: number): LawnArtZone => ({
  id,
  vertices: [
    [lon, 33],
    [lon + 0.0002, 33],
    [lon + 0.0002, 33.0002],
    [lon, 33.0002],
  ],
});

function render(zones: LawnArtZone[], size?: number): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<LawnAvatar zones={zones} size={size} />);
  });
  return tree;
}
const zonesOf = (tree: ReactTestRenderer) => tree.root.findAllByProps({ testID: 'lawn-avatar-zone' });
const circle = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'lawn-avatar')[0];

describe('LawnAvatar', () => {
  it('is a 64 pt white circle by default', () => {
    expect(StyleSheet.flatten(circle(render([])).props.style)).toMatchObject({
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: colors.surface,
    });
  });

  it('with no lawn it is the plain circle: no outline, no empty Svg', () => {
    const tree = render([]);
    expect(zonesOf(tree)).toHaveLength(0);
    expect(circle(tree).children).toHaveLength(0);
  });

  it('draws every zone flat: lawnFill with a 1 px primary edge, no stripes', () => {
    const tree = render([square('front', -97), square('back', -96.9995)]);
    const paths = tree.root.findAll(
      (n) => (n.type as { displayName?: string }).displayName === 'Path',
    );
    expect(paths).toHaveLength(2);
    for (const path of paths) {
      expect(path.props).toMatchObject({
        fill: colors.lawnFill,
        stroke: colors.primary,
        strokeWidth: 1,
      });
    }
    expect(
      tree.root.findAll((n) => (n.type as { displayName?: string }).displayName === 'Line'),
    ).toHaveLength(0);
  });

  it('keeps the outline inside the circle with room around it', () => {
    const tree = render([square('front', -97)], 64);
    const d = tree.root.findAll(
      (n) => (n.type as { displayName?: string }).displayName === 'Path',
    )[0].props.d as string;
    const numbers = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(64 * 0.22 - 0.1);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(64 - 64 * 0.22 + 0.1);
  });

  it('skips zones that cannot be drawn', () => {
    expect(zonesOf(render([{ id: 'bad', vertices: [[0, 0]] }]))).toHaveLength(0);
  });

  it('is decorative: hidden from screen readers', () => {
    const props = circle(render([square('front', -97)])).props;
    expect(props.accessibilityElementsHidden).toBe(true);
    expect(props.importantForAccessibility).toBe('no-hide-descendants');
  });
});
