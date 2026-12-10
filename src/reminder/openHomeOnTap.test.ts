import { openHomeOnTap, type TapNavigation } from './openHomeOnTap';

function nav(routes: string[] | undefined, ready = true) {
  return {
    isReady: () => ready,
    getRootState: () =>
      routes === undefined
        ? undefined
        : { index: routes.length - 1, routes: routes.map((name) => ({ name })) },
    navigate: jest.fn(),
  } satisfies TapNavigation;
}

describe('opening Home from a reminder tap', () => {
  it('switches to Home from any tab', () => {
    const n = nav(['Tabs']);
    expect(openHomeOnTap(n)).toBe(true);
    expect(n.navigate).toHaveBeenCalledWith('Tabs', { screen: 'Home' });
  });

  it('leaves a pushed form alone so its input is not lost', () => {
    for (const top of ['SaveMow', 'MowEdit', 'LawnDraw', 'EquipmentForm']) {
      const n = nav(['Tabs', top]);
      expect(openHomeOnTap(n)).toBe(false);
      expect(n.navigate).not.toHaveBeenCalled();
    }
  });

  it('does nothing before the navigator is ready', () => {
    expect(openHomeOnTap(nav(['Tabs'], false))).toBe(false);
    expect(openHomeOnTap(nav(undefined))).toBe(false);
  });
});
