import { colors } from '../theme';
import { pushedScreenHeaderOptions } from './screenHeader';

describe('pushedScreenHeaderOptions (Header/Title)', () => {
  it('sits flat on the ground: background fill, no shadow or rule', () => {
    expect(pushedScreenHeaderOptions.headerStyle).toEqual({ backgroundColor: colors.background });
    expect(pushedScreenHeaderOptions.headerShadowVisible).toBe(false);
  });

  it('centers a 17 semibold ink title', () => {
    expect(pushedScreenHeaderOptions.headerTitleAlign).toBe('center');
    expect(pushedScreenHeaderOptions.headerTitleStyle).toEqual({
      color: colors.ink,
      fontSize: 17,
      fontWeight: '600',
    });
  });

  it('tints the chevron-only back button and header actions primary', () => {
    expect(pushedScreenHeaderOptions.headerTintColor).toBe(colors.primary);
    expect(pushedScreenHeaderOptions.headerBackButtonDisplayMode).toBe('minimal');
  });
});
