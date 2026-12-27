import { useEffect, useState } from 'react';
import { hasStoredSessionsStrict } from '../mow/asyncStorageRepositories';
import { loadFirstRunGate } from './gate';

/**
 * Whether to open the first-run flow on this launch (D-129). Waits for
 * `ready` (the in-progress timer read and any smoke seed), so it never reads
 * the log before demo data lands. A failed read means do not show.
 */
export function useFirstRunGate(ready: boolean): { loaded: boolean; show: boolean } {
  const [state, setState] = useState({ loaded: false, show: false });
  useEffect(() => {
    if (!ready) return;
    let active = true;
    void loadFirstRunGate(async () => ((await hasStoredSessionsStrict()) ? 1 : 0)).then((show) => {
      if (active) setState({ loaded: true, show });
    });
    return () => {
      active = false;
    };
  }, [ready]);
  return state;
}
