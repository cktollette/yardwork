import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Svg, { Circle, LinearGradient, Stop } from 'react-native-svg';
import StreakRing from './StreakRing';
import { colors } from '../theme';

function render(node: React.ReactElement): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(node);
  });
  return tree;
}

describe('StreakRing', () => {
  it('full: one whole ring stroked with the brand gradient, dark on the left', () => {
    const t = render(<StreakRing value={4} size={68} band={6} full />);
    const gradient = t.root.findByType(LinearGradient);
    expect(gradient.props.x1).toBeLessThan(gradient.props.x2); // left to right
    expect(gradient.props.y1).toBe(gradient.props.y2); // horizontal
    const stops = t.root.findAllByType(Stop).map((s) => s.props.stopColor);
    expect(stops).toEqual(['#2E5E43', '#66B287']);

    const circles = t.root.findAllByType(Circle);
    expect(circles).toHaveLength(1); // no track underneath, no partial arc
    expect(circles[0].props.stroke).toBe(`url(#${gradient.props.id})`);
    expect(circles[0].props.strokeDasharray).toBeUndefined();
    expect(JSON.stringify(t.toJSON())).toContain('4');
  });

  it('empty: a track-colored ring and no gradient', () => {
    const t = render(<StreakRing value={0} size={68} band={6} full={false} />);
    expect(t.root.findAllByType(LinearGradient)).toHaveLength(0);
    const circle = t.root.findByType(Circle);
    expect(circle.props.stroke).toBe(colors.track);
    expect(circle.props.strokeDasharray).toBeUndefined();
    expect(JSON.stringify(t.toJSON())).toContain('0');
  });

  it('sizes the ring from size and band and labels itself for screen readers', () => {
    const t = render(<StreakRing value={12} size={156} band={10} full />);
    const svg = t.root.findByType(Svg);
    expect(svg.props.width).toBe(156);
    expect(svg.props.height).toBe(156);
    const circle = t.root.findByType(Circle);
    expect(circle.props.r).toBe(73); // (size - band) / 2: the stroke stays inside the box
    expect(circle.props.strokeWidth).toBe(10);
    expect(t.root.findByProps({ accessibilityLabel: '12 week streak' })).toBeTruthy();
  });
});
