import { useEffect, useState } from 'react';
import { LogBox } from 'react-native';
import { equipmentRepository } from '../equipment/asyncStorageRepositories';
import { mowRepository, propertyRepository } from '../mow/asyncStorageRepositories';
import { seedSmokeData, smokeSeedRequested } from './smokeSeed';

/**
 * True once the app may render. Immediately true unless this is a development
 * bundle started for the smoke flows, in which case it waits for the demo data
 * to be written first. A failed seed still lets the app render (the flows then
 * fail visibly on empty screens) and dev-logs the cause.
 */
export function useSmokeSeed(): boolean {
  const requested = smokeSeedRequested(__DEV__, process.env.EXPO_PUBLIC_SMOKE_SEED);
  const [ready, setReady] = useState(!requested);
  useEffect(() => {
    if (!requested) return;
    // Dev warning toasts would cover the tab bar and land in the screenshots.
    // Warnings still reach the Metro log.
    LogBox.ignoreAllLogs(true);
    let live = true;
    seedSmokeData(
      { mows: mowRepository, properties: propertyRepository, equipment: equipmentRepository },
      Date.now(),
    )
      .catch((e: unknown) => {
        if (__DEV__) console.warn(`[smoke-seed] failed: ${String(e)}`);
      })
      .finally(() => {
        if (live) setReady(true);
      });
    return () => {
      live = false;
    };
  }, [requested]);
  return ready;
}
