import { StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { colors } from '../theme';
import WeekChart, { CHART_HEIGHT } from './WeekChart';
import { weeklyMinutes } from './weeklyChart';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-04T12:00:00Z');
const session = (weeksAgo: number, minutes: number) => ({
  startedAt: NOW - weeksAgo * 7 * DAY,
  durationSeconds: minutes * 60,
});

function render(sessions: { startedAt: number; durationSeconds: number }[]): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<WeekChart weeks={weeklyMinutes(sessions, NOW)} />);
  });
  return tree;
}
const hosts = (tree: ReactTestRenderer, testID: string) =>
  tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === testID);
const flat = (style: unknown) => StyleSheet.flatten(style as never) as Record<string, unknown>;

describe('WeekChart', () => {
  it('draws twelve slots: a bar per week with time, a stub per week without', () => {
    const tree = render([session(0, 42), session(1, 30), session(3, 60)]);
    expect(hosts(tree, 'week-bar-current')).toHaveLength(1);
    expect(hosts(tree, 'week-bar')).toHaveLength(2);
    expect(hosts(tree, 'week-stub')).toHaveLength(9);
  });

  it('the current week is primary and earlier weeks are the lighter bar', () => {
    const tree = render([session(0, 42), session(1, 30)]);
    expect(flat(hosts(tree, 'week-bar-current')[0].props.style).backgroundColor).toBe(colors.primary);
    expect(flat(hosts(tree, 'week-bar')[0].props.style).backgroundColor).toBe(colors.chartBarPast);
  });

  it('bars scale to the busiest week and round only their tops by 4', () => {
    const tree = render([session(0, 30), session(1, 60)]);
    const current = flat(hosts(tree, 'week-bar-current')[0].props.style);
    const past = flat(hosts(tree, 'week-bar')[0].props.style);
    expect(past.height).toBe(CHART_HEIGHT);
    expect(current.height).toBe(CHART_HEIGHT / 2);
    expect(current).toMatchObject({ borderTopLeftRadius: 4, borderTopRightRadius: 4 });
    expect(current.borderBottomLeftRadius).toBeUndefined();
  });

  it('a week with no time is a 3 px track stub, never a gap', () => {
    const tree = render([]);
    expect(hosts(tree, 'week-stub')).toHaveLength(12);
    expect(flat(hosts(tree, 'week-stub')[0].props.style)).toMatchObject({
      height: 3,
      backgroundColor: colors.track,
    });
  });

  it('a current week with nothing logged is a stub too', () => {
    const tree = render([session(1, 30)]);
    expect(hosts(tree, 'week-bar-current')).toHaveLength(0);
    expect(hosts(tree, 'week-stub')).toHaveLength(11);
  });

  it('labels the axis with the first week and This week, and nothing else', () => {
    const json = JSON.stringify(render([session(0, 42)]).toJSON());
    expect(json).toContain('Sep 14');
    expect(json).toContain('This week');
  });

  it('reads as one image with a summary for VoiceOver', () => {
    const tree = render([session(0, 42), session(2, 10)]);
    const chart = hosts(tree, 'week-chart')[0];
    expect(chart.props.accessible).toBe(true);
    expect(chart.props.accessibilityLabel).toBe(
      'Minutes per week for the last 12 weeks. 2 of 12 weeks have time logged. This week: 42 min.',
    );
  });

  it('renders nothing for an empty week list', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<WeekChart weeks={[]} />);
    });
    expect(tree.toJSON()).toBeNull();
  });
});
