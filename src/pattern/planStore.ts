import AsyncStorage from '@react-native-async-storage/async-storage';
import { isMowPattern, type MowPattern } from './pattern';

/**
 * The saved plan for the next mow (pattern-planner.md section 6): one device-level key in a
 * versioned envelope `{ version: 1, plan }`. A malformed or unreadable value reads as no plan
 * (dev-logged). A failed write throws, so the planner can say so and stay open.
 */

export const PATTERN_PLAN_KEY = '@yardwork/pattern_plan';
const VERSION = 1;

function devWarn(message: string): void {
  if (__DEV__) console.warn(`[pattern] ${message}`);
}

export async function readPatternPlan(): Promise<MowPattern | null> {
  try {
    const raw = await AsyncStorage.getItem(PATTERN_PLAN_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      (parsed as { version?: unknown }).version === VERSION &&
      isMowPattern((parsed as { plan?: unknown }).plan)
    ) {
      const { kind, heading } = (parsed as { plan: MowPattern }).plan;
      return { kind, heading };
    }
    devWarn(`dropped a malformed ${PATTERN_PLAN_KEY}`);
    return null;
  } catch (e) {
    devWarn(`could not read ${PATTERN_PLAN_KEY}: ${String(e)}`);
    return null;
  }
}

export async function writePatternPlan(plan: MowPattern): Promise<void> {
  const { kind, heading } = plan;
  await AsyncStorage.setItem(
    PATTERN_PLAN_KEY,
    JSON.stringify({ version: VERSION, plan: { kind, heading } }),
  );
}
