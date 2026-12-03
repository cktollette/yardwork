import { colors } from './colors';

/**
 * Named elevation styles, both ink-tinted.
 * - `floating`: tight lift for small dark chrome (the in-progress banner).
 * - `tabBar`: wide, soft lift for the white floating tab bar (and, later, the
 *   lawn-drawing controls that share its shadow).
 */
export const shadows = {
  floating: {
    shadowColor: colors.ink,
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
  tabBar: {
    shadowColor: colors.ink,
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
} as const;
