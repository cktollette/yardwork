import { useEffect, useState } from 'react';
import { IDLE_TIMER, isIdle, type TimerState } from './mowSegments';
import { loadTimerState } from './timerStorage';

/**
 * A tiny shared store for the ONE in-progress mow timer, so several surfaces stay
 * in sync without a state library: the launch gate (cold-launch routing), the
 * in-progress banner, Home's "Mowing now" state, and the Mow tab itself.
 *
 * The store is the single source of truth. The Mow tab (which stays mounted
 * while other tabs are focused) renders from it and PUBLISHES every transition
 * here, persisting each one; the banner's Finish clears it. On launch the store
 * hydrates once from storage (loadTimerState, which also performs quarantine),
 * so the gate can decide whether to resume before the navigator renders.
 */

export interface InProgressSnapshot {
  /** false until the first hydrate resolves — the gate waits on this. */
  loaded: boolean;
  state: TimerState;
}

let current: InProgressSnapshot = { loaded: false, state: IDLE_TIMER };
let hydrateStarted = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const l of listeners) l();
}

/** Latest timer state: call from the Mow tab on every transition. */
export function publishTimerState(state: TimerState): void {
  current = { loaded: true, state };
  emit();
}

/**
 * The latest timer state, read at call time. For code that resumes after an
 * await (the camera on the Before you mow card) and must not act on a stale
 * render's copy.
 */
export function getInProgressTimerState(): TimerState {
  return current.state;
}

/** Reset the store to idle: call on Finish. */
export function publishTimerCleared(): void {
  current = { loaded: true, state: IDLE_TIMER };
  emit();
}

/**
 * Hydrate the store from storage exactly once. Safe to call from many mounts;
 * only the first triggers the read. Resolves the `loaded` gate.
 */
export async function hydrateInProgressTimer(): Promise<void> {
  if (hydrateStarted) return;
  hydrateStarted = true;
  try {
    const restored = await loadTimerState();
    current = { loaded: true, state: restored ?? IDLE_TIMER };
  } catch (e) {
    // loadTimerState is designed never to throw, but if it ever does the gate
    // must still RESOLVE (to idle -> Tabs) rather than hang forever on the
    // pre-navigator loading screen.
    if (__DEV__) console.warn(`[timer] hydrate failed, resolving idle: ${String(e)}`);
    current = { loaded: true, state: IDLE_TIMER };
  }
  emit();
}

/** Subscribe to the shared in-progress timer snapshot. */
export function useInProgressTimer(): InProgressSnapshot {
  const [snap, setSnap] = useState<InProgressSnapshot>(current);
  useEffect(() => {
    const listener = () => setSnap(current);
    listeners.add(listener);
    void hydrateInProgressTimer();
    listener(); // catch a change between first render and subscribe
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return snap;
}

/**
 * Whether a hydrated snapshot represents a mow to resume (running or paused).
 * Idle: no resume. Used by the launch gate to open on the Mow tab.
 */
export function shouldResumeTimer(state: TimerState): boolean {
  return !isIdle(state);
}

/** Reset module state between tests (the store is a module-level singleton). */
export function __resetInProgressTimerStoreForTests(): void {
  current = { loaded: false, state: IDLE_TIMER };
  hydrateStarted = false;
  listeners.clear();
}
