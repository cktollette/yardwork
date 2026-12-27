import AsyncStorage from '@react-native-async-storage/async-storage';
import { firstRunSteps, loadFirstRunGate, shouldShowFirstRun } from './gate';
import { writeFirstRunRecord } from './firstRunStore';
import { ONBOARDING_DISMISSED_KEY } from '../lawn/prompts';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const zone = (grassType?: string) => ({
  id: 'z',
  name: 'Lawn',
  vertices: [],
  areaSqFt: 100,
  ...(grassType ? { grassType } : {}),
});

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('shouldShowFirstRun (D-129)', () => {
  it('shows only when all three hold; each alone blocks it', () => {
    const base = { sessionCount: 0, recordExists: false, onboardingDismissed: false };
    expect(shouldShowFirstRun(base)).toBe(true);
    expect(shouldShowFirstRun({ ...base, sessionCount: 1 })).toBe(false);
    expect(shouldShowFirstRun({ ...base, recordExists: true })).toBe(false);
    expect(shouldShowFirstRun({ ...base, onboardingDismissed: true })).toBe(false);
  });
});

describe('loadFirstRunGate', () => {
  it('a new install passes', async () => {
    expect(await loadFirstRunGate(async () => 0)).toBe(true);
  });

  it('a logged session, the record, or the old flag blocks it, read from storage', async () => {
    expect(await loadFirstRunGate(async () => 2)).toBe(false);
    await AsyncStorage.setItem(ONBOARDING_DISMISSED_KEY, '1');
    expect(await loadFirstRunGate(async () => 0)).toBe(false);
    await AsyncStorage.clear();
    await writeFirstRunRecord({ finishedAt: 1, outcome: 'done' });
    expect(await loadFirstRunGate(async () => 0)).toBe(false);
  });

  it('a failed read of the log, the record, or the flag means do not show', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const fail = async (): Promise<never> => {
      throw new Error('io');
    };
    expect(await loadFirstRunGate(fail)).toBe(false);
    expect(await loadFirstRunGate(async () => 0, { recordExists: fail })).toBe(false);
    expect(await loadFirstRunGate(async () => 0, { onboardingDismissed: fail })).toBe(false);
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValue(new Error('io'));
    expect(await loadFirstRunGate(async () => 0)).toBe(false);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('firstRunSteps', () => {
  it('asks all four on an empty property', () => {
    expect(firstRunSteps({ zones: [] })).toEqual(['goal', 'zone', 'grass', 'trace']);
  });

  it('leaves out each step whose answer exists', () => {
    expect(firstRunSteps({ hardinessZone: '8a', zones: [] })).toEqual(['goal', 'grass', 'trace']);
    expect(firstRunSteps({ zones: [zone()] })).toEqual(['goal', 'zone', 'grass']);
    expect(firstRunSteps({ hardinessZone: '7b', zones: [zone('Bermuda')] })).toEqual(['goal']);
  });
});
