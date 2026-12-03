import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Svg, { Circle, ClipPath, G, Path, Polygon, Rect } from 'react-native-svg';
import { colors } from '../theme';
import { HomeIcon, LawnIcon, LogIcon, MowIcon, ProfileIcon, TabIcon } from './TabIcons';

function render(node: React.ReactElement): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(node);
  });
  return tree;
}

describe('TabIcons', () => {
  it('every icon is 24pt on a 24 x 24 grid', () => {
    for (const icon of [
      <HomeIcon color="#000" />,
      <ProfileIcon color="#000" />,
      <MowIcon />,
      <LogIcon color="#000" />,
      <LawnIcon color="#000" />,
    ]) {
      const svg = render(icon).root.findByType(Svg);
      expect(svg.props).toMatchObject({ width: 24, height: 24, viewBox: '0 0 24 24' });
    }
  });

  it('Home is one filled house path in the given color', () => {
    const paths = render(<HomeIcon color={colors.ink} />).root.findAllByType(Path);
    expect(paths).toHaveLength(1);
    expect(paths[0].props.fill).toBe(colors.ink);
  });

  it('Profile is a head circle over shoulders', () => {
    const t = render(<ProfileIcon color={colors.primary} />);
    expect(t.root.findByType(Circle).props).toMatchObject({ cx: 12, cy: 7.5, r: 4, fill: colors.primary });
    expect(t.root.findByType(Path).props).toMatchObject({
      d: 'M4 20.2C4 16.3 7.6 14 12 14s8 2.3 8 6.2c0 .5-.4.8-.8.8H4.8C4.4 21 4 20.7 4 20.2Z',
      fill: colors.primary,
    });
  });

  it('Log is two stacked rounded rectangles', () => {
    const rects = render(<LogIcon color={colors.ink} />).root.findAllByType(Rect);
    expect(rects.map((r) => r.props)).toEqual([
      { x: 3, y: 3.5, width: 18, height: 7.5, rx: 2.2, fill: colors.ink },
      { x: 3, y: 13, width: 18, height: 7.5, rx: 2.2, fill: colors.ink },
    ]);
  });

  it('Lawn is an irregular five-point polygon', () => {
    const polygon = render(<LawnIcon color={colors.ink} />).root.findByType(Polygon);
    expect(polygon.props.points.trim().split(/\s+/)).toHaveLength(5);
    expect(polygon.props.fill).toBe(colors.ink);
  });

  it('Mow is a primary disc with two stripeLight stripes clipped to the disc', () => {
    const t = render(<MowIcon />);
    const clip = t.root.findByType(ClipPath);
    expect(clip.findByType(Circle).props).toMatchObject({ cx: 12, cy: 12, r: 10 });

    const disc = t.root.findAllByType(Circle).find((c) => c.props.fill !== undefined)!;
    expect(disc.props).toMatchObject({ cx: 12, cy: 12, r: 10, fill: colors.primary });

    const group = t.root.findByType(G);
    expect(group.props.clipPath).toBe(`url(#${clip.props.id})`);
    const stripes = group.findAllByType(Path);
    expect(stripes.map((s) => s.props.d)).toEqual([
      'M9 0 L13 0 L1 24 L-3 24 Z',
      'M19 0 L23 0 L11 24 L7 24 Z',
    ]);
    for (const s of stripes) expect(s.props.fill).toBe(colors.stripeLight);
  });

  it('the Mow disc wears the same colors whether the tab is active or not', () => {
    const fills = (color: string) =>
      render(<TabIcon name="Mow" color={color} />)
        .root.findAll((n) => typeof n.type !== 'string' && n.props.fill !== undefined)
        .map((n) => n.props.fill);
    expect(fills(colors.primary)).toEqual(fills(colors.ink));
    expect(fills(colors.ink)).not.toContain(colors.ink);
  });

  it('the other tabs take the tint they are given', () => {
    for (const name of ['Home', 'Profile', 'Log', 'Lawn'] as const) {
      const fills = render(<TabIcon name={name} color={colors.primary} />)
        .root.findAll((n) => typeof n.type !== 'string' && n.props.fill !== undefined)
        .map((n) => n.props.fill);
      expect(fills.length).toBeGreaterThan(0);
      expect(new Set(fills)).toEqual(new Set([colors.primary]));
    }
  });
});
