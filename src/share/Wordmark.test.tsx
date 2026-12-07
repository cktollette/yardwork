import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Svg, { G, LinearGradient, Path, Polygon } from 'react-native-svg';
import Wordmark from './Wordmark';

function render(node: React.ReactElement): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(node);
  });
  return tree;
}

describe('Wordmark', () => {
  it('defaults to the gradient variant: defines the six letterform gradients and fills letters from them', () => {
    const tree = render(<Wordmark />);

    // One dereferenced LinearGradient per letterform (no xlink inheritance).
    const grads = tree.root.findAllByType(LinearGradient);
    expect(grads).toHaveLength(6);
    // Direction preserved: x1 (light) on the right (~1080), x2 (dark) on the left.
    for (const g of grads) {
      expect(g.props.x1).toBeGreaterThan(g.props.x2);
    }

    // Letterforms (3 polygons + 3 paths) reference the gradients by url().
    const polys = tree.root.findAllByType(Polygon);
    expect(polys).toHaveLength(3);
    for (const p of polys) {
      expect(p.props.fill).toMatch(/^url\(#wm-grad-\d\)$/);
    }
    // The three letter paths are gradient-filled; the tagline paths are solid dark.
    const paths = tree.root.findAllByType(Path);
    const gradientPaths = paths.filter((p) => /^url\(/.test(p.props.fill));
    const solidPaths = paths.filter((p) => p.props.fill === '#2e5e43');
    expect(gradientPaths).toHaveLength(3);
    expect(solidPaths.length).toBeGreaterThan(0); // the tagline glyphs
  });

  it('white variant: no gradients, every shape filled white', () => {
    const tree = render(<Wordmark variant="white" />);

    expect(tree.root.findAllByType(LinearGradient)).toHaveLength(0);
    for (const p of tree.root.findAllByType(Polygon)) {
      expect(p.props.fill).toBe('#FFFFFF');
    }
    for (const p of tree.root.findAllByType(Path)) {
      expect(p.props.fill).toBe('#FFFFFF');
    }
  });

  it('is labelled "Klippa" for accessibility and forwards testID and width-derived height', () => {
    const tree = render(<Wordmark width={520} testID="wm" />);
    const svg = tree.root.findByType(Svg);
    expect(svg.props.testID).toBe('wm');
    expect(svg.props.accessibilityLabel).toBe('Klippa');
    expect(svg.props.width).toBe(520);
    // Height derives from the 1080:258 aspect ratio.
    expect(svg.props.height).toBeCloseTo((520 * 258) / 1080, 5);
  });

  it('mark variant: letterforms only in one flat color, viewBox cropped above the tagline', () => {
    const tree = render(<Wordmark variant="mark" color="#2E5E43" height={22} testID="mark" />);
    const svg = tree.root.findByType(Svg);
    expect(svg.props.viewBox).toBe('0 0 1080 194');
    expect(svg.props.accessibilityLabel).toBe('Klippa');
    // Sized by height; width derives from the cropped 1080:194 aspect ratio.
    expect(svg.props.height).toBe(22);
    expect(svg.props.width).toBeCloseTo((22 * 1080) / 194, 5);

    // No gradient (functional chrome) and no tagline group.
    expect(tree.root.findAllByType(LinearGradient)).toHaveLength(0);
    expect(tree.root.findAllByType(G)).toHaveLength(0);
    // Same letterform geometry as the other variants: 3 polygons + 3 paths.
    const polys = tree.root.findAllByType(Polygon);
    const paths = tree.root.findAllByType(Path);
    expect(polys).toHaveLength(3);
    expect(paths).toHaveLength(3);
    for (const shape of [...polys, ...paths]) {
      expect(shape.props.fill).toBe('#2E5E43');
    }
  });

  it('the full variants keep the 1080:258 viewBox and their tagline', () => {
    const tree = render(<Wordmark variant="white" />);
    expect(tree.root.findByType(Svg).props.viewBox).toBe('0 0 1080 258');
    expect(tree.root.findAllByType(G)).toHaveLength(1);
  });

  it('tagline={false} crops a full variant to the letterforms and keeps its fill', () => {
    const tree = render(<Wordmark variant="gradient" tagline={false} width={318} />);
    const svg = tree.root.findByType(Svg);
    expect(svg.props.viewBox).toBe('0 0 1080 194');
    expect(svg.props.height).toBeCloseTo((318 * 194) / 1080, 5);
    expect(tree.root.findAllByType(G)).toHaveLength(0);
    expect(tree.root.findAllByType(LinearGradient)).toHaveLength(6);
  });
});
