import { useEffect } from 'react';
import { AppState } from 'react-native';
import { mowRepository } from '../mow/asyncStorageRepositories';
import { createBackfillRunner } from './backfillActivity';
import { activityService } from './HealthKitActivityService';

const runBackfill = createBackfillRunner({ repository: mowRepository, service: activityService });

/**
 * Fills in late wearable activity on recent mows (see backfillActivity.ts):
 * once at launch and whenever the app returns to the foreground, throttled.
 * Fire and forget: nothing renders from it, and it never throws.
 */
export function useActivityBackfill(): void {
  useEffect(() => {
    void runBackfill();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void runBackfill();
    });
    return () => subscription.remove();
  }, []);
}
