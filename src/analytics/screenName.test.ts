import { activeScreenName } from './screenName';

describe('activeScreenName', () => {
  it('returns the focused tab inside the root stack', () => {
    expect(
      activeScreenName({
        index: 0,
        routes: [
          {
            name: 'Tabs',
            state: { index: 2, routes: [{ name: 'Home' }, { name: 'Mow' }, { name: 'Log' }] },
          },
        ],
      }),
    ).toBe('Log');
  });

  it('returns a pushed screen and ignores its params', () => {
    const name = activeScreenName({
      index: 1,
      routes: [{ name: 'Tabs' }, { name: 'MowDetail', params: { mowId: 'abc-123' } }],
    });
    expect(name).toBe('MowDetail');
  });

  it('returns the navigator name when its nested state is not mounted yet', () => {
    expect(activeScreenName({ index: 0, routes: [{ name: 'Tabs' }] })).toBe('Tabs');
  });

  it('falls back to the last route when the index is missing or out of range', () => {
    expect(activeScreenName({ routes: [{ name: 'Tabs' }, { name: 'Garage' }] })).toBe('Garage');
    expect(activeScreenName({ index: 9, routes: [{ name: 'Tabs' }, { name: 'Garage' }] })).toBe(
      'Garage',
    );
  });

  it('returns undefined for anything that is not a navigation state', () => {
    expect(activeScreenName(undefined)).toBeUndefined();
    expect(activeScreenName(null)).toBeUndefined();
    expect(activeScreenName({ routes: [] })).toBeUndefined();
    expect(activeScreenName({ routes: [null] })).toBeUndefined();
    expect(activeScreenName('Home')).toBeUndefined();
  });

  it('stops on a cyclic state instead of looping forever', () => {
    const state: { index: number; routes: Array<{ name: string; state?: unknown }> } = {
      index: 0,
      routes: [{ name: 'Loop' }],
    };
    state.routes[0].state = state;
    expect(activeScreenName(state)).toBe('Loop');
  });
});
