import * as Application from 'expo-application';
import { Platform } from 'react-native';

/**
 * The device details sent with every event. The privacy policy lists what may
 * be sent; this is a subset of it: iOS version, app version and build,
 * language, and time zone. Nothing here identifies the device or the person:
 * no device name, no vendor or advertising identifier, no screen recording.
 * The iPhone model is not sent (it would need another native module).
 *
 * Each value is checked against a tight pattern and left out when it does not
 * match, so an unexpected platform value can never smuggle text out.
 */

const VERSION = /^[0-9A-Za-z.]{1,20}$/;
const LOCALE = /^[A-Za-z0-9-]{2,24}$/;
const TIME_ZONE = /^[A-Za-z0-9_+\-/]{1,40}$/;

function matching(value: unknown, pattern: RegExp): string | undefined {
  const text = typeof value === 'number' ? String(value) : value;
  return typeof text === 'string' && pattern.test(text) ? text : undefined;
}

function intlOptions(): { locale?: string; timeZone?: string } {
  try {
    return Intl.DateTimeFormat().resolvedOptions();
  } catch {
    return {};
  }
}

export type DeviceProperties = Record<string, string>;

export function deviceProperties(): DeviceProperties {
  const intl = intlOptions();
  const candidates: Record<string, string | undefined> = {
    $os_name: Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : undefined,
    $os_version: matching(Platform.Version, VERSION),
    $app_version: matching(Application.nativeApplicationVersion, VERSION),
    $app_build: matching(Application.nativeBuildVersion, VERSION),
    $locale: matching(intl.locale, LOCALE),
    $timezone: matching(intl.timeZone, TIME_ZONE),
  };
  const out: DeviceProperties = { $device_type: 'Mobile' };
  for (const [key, value] of Object.entries(candidates)) {
    if (value !== undefined) out[key] = value;
  }
  return out;
}
