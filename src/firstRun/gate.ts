import AsyncStorage from '@react-native-async-storage/async-storage';
import { ONBOARDING_DISMISSED_KEY } from '../lawn/prompts';
import type { Property } from '../mow/models';
import { firstRunRecordExists } from './firstRunStore';

/**
 * Who sees the first-run flow (D-129, spec section 1), and which steps.
 * Pure predicates plus one loader. A failed read anywhere means "do not
 * show": an existing user must never be put through it by mistake.
 */

export type FirstRunStep = 'goal' | 'zone' | 'grass' | 'trace';

export function shouldShowFirstRun(args: {
  sessionCount: number;
  recordExists: boolean;
  onboardingDismissed: boolean;
}): boolean {
  return args.sessionCount === 0 && !args.recordExists && !args.onboardingDismissed;
}

/** The steps still to ask: one whose answer already exists is left out. */
export function firstRunSteps(property: Pick<Property, 'hardinessZone' | 'zones'>): FirstRunStep[] {
  const zones = Array.isArray(property.zones) ? property.zones : [];
  const steps: FirstRunStep[] = ['goal'];
  if (!property.hardinessZone) steps.push('zone');
  if (!zones.some((z) => typeof z.grassType === 'string' && z.grassType.length > 0)) {
    steps.push('grass');
  }
  if (zones.length === 0) steps.push('trace');
  return steps;
}

export interface FirstRunGateSources {
  sessionCount: () => Promise<number>;
  recordExists: () => Promise<boolean>;
  onboardingDismissed: () => Promise<boolean>;
}

/** The old lawn alert's answer, read strictly: a storage error throws. */
async function onboardingDismissedStrict(): Promise<boolean> {
  return (await AsyncStorage.getItem(ONBOARDING_DISMISSED_KEY)) === '1';
}

export async function loadFirstRunGate(
  sessionCount: () => Promise<number>,
  sources: Partial<FirstRunGateSources> = {},
): Promise<boolean> {
  try {
    const [count, exists, dismissed] = await Promise.all([
      sessionCount(),
      (sources.recordExists ?? firstRunRecordExists)(),
      (sources.onboardingDismissed ?? onboardingDismissedStrict)(),
    ]);
    return shouldShowFirstRun({
      sessionCount: count,
      recordExists: exists,
      onboardingDismissed: dismissed,
    });
  } catch (e) {
    if (__DEV__) console.warn(`[first-run] gate read failed, not showing: ${String(e)}`);
    return false;
  }
}
