import { StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import LawnArt from './LawnArt';
import { patternPasses, stripeLines, type LawnArtZone } from './lawnArtGeometry';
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
    tree = create(
      <LawnArt zones={zones} height={150} accessibilityLabel="Your lawn: Front, Back" />,
    );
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

  describe('name tags (the Lawn tab hero)', () => {
    const named = [
      { ...square('front', -97), name: 'Front' },
      { ...square('back', -96.9995), name: 'Back' },
    ];
    function renderNamed(zones: LawnArtZone[], showNames = true): ReactTestRenderer {
      let tree!: ReactTestRenderer;
      act(() => {
        tree = create(<LawnArt zones={zones} height={150} showNames={showNames} />);
      });
      return tree;
    }
    const layout = (tree: ReactTestRenderer, width: number) =>
      act(() =>
        tree.root
          .findAll((n) => typeof n.type === 'string' && n.props.testID === 'lawn-art')[0]
          .props.onLayout({ nativeEvent: { layout: { width, height: 150 } } }),
      );
    const tags = (tree: ReactTestRenderer) =>
      tree.root
        .findAll((n) => typeof n.type === 'string' && n.props.testID === 'lawn-art-tag')
        .map((n) => n.props.children as string);

    it('are off unless asked for: Mow detail draws the art bare', () => {
      const tree = renderNamed(named, false);
      expect(tags(tree)).toEqual([]);
      expect(
        tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'lawn-art')[0]
          .props.onLayout,
      ).toBeUndefined();
    });

    it('wait for the art to be laid out, then name every zone', () => {
      const tree = renderNamed(named);
      expect(tags(tree)).toEqual([]);
      layout(tree, 320);
      expect(tags(tree)).toEqual(['Front', 'Back']);
    });

    it('sit in the middle of a square zone, west zone left of east zone', () => {
      const tree = renderNamed(named);
      layout(tree, 320);
      const slots = tree.root
        .findAll(
          (n) =>
            typeof n.type === 'string' &&
            StyleSheet.flatten(n.props.style)?.position === 'absolute',
        )
        .map(
          (n) =>
            StyleSheet.flatten(n.props.style) as {
              left: number;
              top: number;
              width: number;
              height: number;
            },
        );
      expect(slots).toHaveLength(2);
      const centers = slots.map((s) => ({ x: s.left + s.width / 2, y: s.top + s.height / 2 }));
      expect(centers[0].x).toBeLessThan(centers[1].x);
      // Same latitude: both tags on the art's vertical middle.
      expect(centers[0].y).toBeCloseTo(75, 0);
      expect(centers[1].y).toBeCloseTo(75, 0);
      // The two together are centered in the 320 box.
      expect((centers[0].x + centers[1].x) / 2).toBeCloseTo(160, 0);
    });

    it('follow the art when the view is wider than the box (letterboxed sideways)', () => {
      const tree = renderNamed(named);
      layout(tree, 320);
      const leftAt = () =>
        tree.root
          .findAll(
            (n) =>
              typeof n.type === 'string' &&
              StyleSheet.flatten(n.props.style)?.position === 'absolute',
          )
          .map((n) => (StyleSheet.flatten(n.props.style) as { left: number }).left);
      const narrow = leftAt();
      layout(tree, 360);
      expect(leftAt()).toEqual(narrow.map((x) => x + 20));
    });

    it("leave off the smaller zone's tag when two tags would overlap", () => {
      const big: LawnArtZone = {
        id: 'big',
        name: 'Front yard by the street',
        vertices: [
          [-97, 33],
          [-96.9996, 33],
          [-96.9996, 33.0002],
          [-97, 33.0002],
        ],
      };
      const small: LawnArtZone = {
        id: 'small',
        name: 'Side strip along fence',
        vertices: [
          [-96.99958, 33.00008],
          [-96.99955, 33.00008],
          [-96.99955, 33.00012],
          [-96.99958, 33.00012],
        ],
      };
      const tree = renderNamed([small, big]);
      layout(tree, 320);
      expect(tags(tree)).toEqual(['Front yard by the street']);
    });

    it('keep every tag at least 6 inside the panel', () => {
      const tree = renderNamed(named);
      layout(tree, 320);
      const slots = tree.root
        .findAll(
          (n) =>
            typeof n.type === 'string' &&
            StyleSheet.flatten(n.props.style)?.position === 'absolute',
        )
        .map(
          (n) =>
            StyleSheet.flatten(n.props.style) as {
              left: number;
              top: number;
              width: number;
              height: number;
            },
        );
      for (const s of slots) {
        expect(s.left).toBeGreaterThanOrEqual(6);
        expect(s.top).toBeGreaterThanOrEqual(6);
        expect(s.left + s.width).toBeLessThanOrEqual(314);
        expect(s.top + s.height).toBeLessThanOrEqual(144);
      }
    });

    it('cut a long name inside its placed box, at a fixed text size', () => {
      const tree = renderNamed([
        { ...square('front', -97), name: 'BACK YARD BY THE OLD OAK TREE' },
      ]);
      layout(tree, 320);
      const text = tree.root.findAll(
        (n) => typeof n.type === 'string' && n.props.testID === 'lawn-art-tag',
      )[0];
      expect(text.props.allowFontScaling).toBe(false);
      const pill = text.parent!;
      const slot = tree.root.findAll(
        (n) =>
          typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.position === 'absolute',
      )[0];
      const slotWidth = (StyleSheet.flatten(slot.props.style) as { width: number }).width;
      let node: typeof pill | null = pill;
      while (node && StyleSheet.flatten(node.props.style)?.maxWidth === undefined)
        node = node.parent;
      expect(StyleSheet.flatten(node!.props.style).maxWidth).toBeLessThanOrEqual(slotWidth);
      expect(slotWidth).toBe(132);
    });

    it('skip a zone with no name, and one that cannot be drawn', () => {
      const tree = renderNamed([
        { ...square('front', -97), name: '  ' },
        { ...square('back', -96.9995), name: 'Back' },
        { id: 'bad', name: 'Side', vertices: [[0, 0]] },
      ]);
      layout(tree, 320);
      expect(tags(tree)).toEqual(['Back']);
    });

    it('are white pills in ink that never take a tap', () => {
      const tree = renderNamed(named);
      layout(tree, 320);
      const tag = tree.root.findAll(
        (n) => typeof n.type === 'string' && n.props.testID === 'lawn-art-tag',
      )[0];
      expect(tag.props.numberOfLines).toBe(1);
      expect(StyleSheet.flatten(tag.props.style).color).toBe(colors.ink);
      // Walk up from the text to the pill, then to the slot that positions it.
      let node = tag.parent;
      while (node && StyleSheet.flatten(node.props.style)?.backgroundColor === undefined) {
        node = node.parent;
      }
      expect(StyleSheet.flatten(node!.props.style).backgroundColor).toBe(colors.surface);
      while (node && node.props.pointerEvents === undefined) node = node.parent;
      expect(node!.props.pointerEvents).toBe('none');
    });
  });
});

describe('LawnArt - mowing patterns (D-139)', () => {
  const zones = [square('front', -97)];
  function renderPattern(pattern?: { kind: string; heading: number }, label?: string) {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <LawnArt
          zones={zones}
          height={150}
          pattern={pattern as never}
          accessibilityLabel={label}
        />,
      );
    });
    return tree;
  }
  const lines = (tree: ReactTestRenderer) =>
    byName(tree, 'Line').map(({ props: { x1, y1, x2, y2 } }) => ({ x1, y1, x2, y2 }));
  const passes = (tree: ReactTestRenderer) =>
    byName(tree, 'G').filter((g) => g.props.testID === 'lawn-art-pass');

  it('with no pattern draws exactly the 45 degree stripes, at full opacity', () => {
    const tree = renderPattern();
    expect(lines(tree)).toEqual(stripeLines(320, 150, 9));
    expect(passes(tree).map((g) => g.props.opacity)).toEqual([1]);
    const frame = tree.root.find((n) => typeof n.type === 'string' && n.props.testID === 'lawn-art');
    expect(frame.props.accessibilityLabel).toBe('Your lawn');
  });

  it('draws stripes along the heading in one full pass', () => {
    const tree = renderPattern({ kind: 'stripes', heading: 90 });
    expect(passes(tree).map((g) => g.props.opacity)).toEqual([1]);
    expect(lines(tree)).toEqual(patternPasses({ kind: 'stripes', heading: 90 }, 320, 150, 9)[0].lines);
  });

  it('draws the two-pass kinds as two groups at 50 percent', () => {
    for (const kind of ['checkerboard', 'diamonds']) {
      const tree = renderPattern({ kind, heading: 0 });
      expect(passes(tree).map((g) => g.props.opacity)).toEqual([0.5, 0.5]);
      expect(byName(tree, 'Line').every((l) => l.props.stroke === colors.greenLight)).toBe(true);
    }
  });

  it('names the pattern to VoiceOver', () => {
    const tree = renderPattern({ kind: 'checkerboard', heading: 0 }, 'Lawn drawing');
    const frame = tree.root.find((n) => typeof n.type === 'string' && n.props.testID === 'lawn-art');
    expect(frame.props.accessibilityLabel).toBe('Lawn drawing, checkerboard, N-S');
  });
});
