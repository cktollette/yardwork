import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import LawnArt from './LawnArt';
import type { LawnArtZone } from './lawnArtGeometry';
import { colors } from '../theme';

const square = (id: string, lon: number): LawnArtZone => ({
  id,
  vertices: [
    [lon, 33],
    [lon + 0.0002, 33],
    [lon + 0.0002, 33.0002],
    [lon, 33.0002],
  ],
});

function render(zones: LawnArtZone[]): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<LawnArt zones={zones} height={150} accessibilityLabel="Your lawn: Front, Back" />);
  });
  return tree;
}

const byName = (tree: ReactTestRenderer, name: string) =>
  tree.root.findAll((n) => (n.type as { displayName?: string }).displayName === name);

describe('LawnArt', () => {
  it('renders nothing when no zone can be drawn', () => {
    expect(render([]).toJSON()).toBeNull();
    expect(render([{ id: 'a', vertices: [[0, 0]] }]).toJSON()).toBeNull();
  });

  it('draws each zone as a striped fill inside a primary outline', () => {
    const tree = render([square('front', -97), square('back', -96.9995)]);
    expect(
      tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'lawn-art-zone'),
    ).toHaveLength(2);

    const paths = byName(tree, 'Path');
    const fills = paths.filter((p) => p.props.fill === colors.stripeLight);
    const outlines = paths.filter((p) => p.props.stroke === colors.primary);
    expect(fills).toHaveLength(2);
    expect(outlines).toHaveLength(2);
    expect(outlines[0].props.strokeWidth).toBe(2);
    expect(outlines[0].props.fill).toBe('none');

    const stripes = byName(tree, 'Line');
    expect(stripes.length).toBeGreaterThan(0);
    expect(stripes.every((l) => l.props.stroke === colors.greenLight)).toBe(true);
  });

  it('clips each zone to its own path with a unique id', () => {
    const tree = render([square('front', -97), square('back', -96.9995)]);
    const clips = byName(tree, 'ClipPath');
    expect(clips).toHaveLength(2);
    const ids = clips.map((c) => c.props.id as string);
    expect(new Set(ids).size).toBe(2);
    const used = byName(tree, 'G')
      .map((g) => g.props.clipPath as string | undefined)
      .filter(Boolean);
    expect(used).toEqual(ids.map((id) => `url(#${id})`));
  });

  it('is one image to VoiceOver, named by the caller', () => {
    const tree = render([square('front', -97)]);
    const frame = tree.root.findByProps({ accessibilityRole: 'image' });
    expect(frame.props.accessibilityLabel).toBe('Your lawn: Front, Back');
  });
});
