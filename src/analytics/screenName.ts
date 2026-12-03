/**
 * The name of the focused screen in a React Navigation state: the deepest
 * active route (`Tabs` > `Log` reads as `Log`). Route NAMES only. Params are
 * never read, so a mow id or anything else passed to a screen cannot end up in
 * an event. Pure.
 */
interface RouteLike {
  name?: unknown;
  state?: unknown;
}

interface StateLike {
  index?: unknown;
  routes?: unknown;
}

export function activeScreenName(state: unknown): string | undefined {
  let current: unknown = state;
  let name: string | undefined;
  // Bounded walk: navigators nest two deep today; ten is far past any real tree.
  for (let depth = 0; depth < 10; depth += 1) {
    if (typeof current !== 'object' || current === null) break;
    const { index, routes } = current as StateLike;
    if (!Array.isArray(routes) || routes.length === 0) break;
    const i = typeof index === 'number' && index >= 0 && index < routes.length ? index : routes.length - 1;
    const route = routes[i] as RouteLike | null;
    if (typeof route !== 'object' || route === null) break;
    if (typeof route.name === 'string') name = route.name;
    current = route.state;
  }
  return name;
}
