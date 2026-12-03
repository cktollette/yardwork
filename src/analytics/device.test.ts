import { Platform } from 'react-native';
import { deviceProperties } from './device';

jest.mock('expo-application', () => ({
  nativeApplicationVersion: '1.0.0',
  nativeBuildVersion: '18',
}));

const ALLOWED = [
  '$device_type',
  '$os_name',
  '$os_version',
  '$app_version',
  '$app_build',
  '$locale',
  '$timezone',
];

afterEach(() => jest.restoreAllMocks());

describe('deviceProperties', () => {
  it('sends only the details the privacy policy lists', () => {
    const props = deviceProperties();
    for (const key of Object.keys(props)) expect(ALLOWED).toContain(key);
    expect(props.$device_type).toBe('Mobile');
    expect(props.$app_version).toBe('1.0.0');
    expect(props.$app_build).toBe('18');
    expect(props.$os_name).toBe(Platform.OS === 'ios' ? 'iOS' : 'Android');
  });

  it('reports language and time zone from Intl', () => {
    jest.spyOn(Intl, 'DateTimeFormat').mockReturnValue({
      resolvedOptions: () => ({ locale: 'en-US', timeZone: 'America/Chicago' }),
    } as unknown as Intl.DateTimeFormat);
    expect(deviceProperties()).toMatchObject({ $locale: 'en-US', $timezone: 'America/Chicago' });
  });

  it('leaves out a value that does not look like what it should be', () => {
    jest.spyOn(Intl, 'DateTimeFormat').mockReturnValue({
      resolvedOptions: () => ({ locale: 'not a locale!', timeZone: 'x'.repeat(60) }),
    } as unknown as Intl.DateTimeFormat);
    const props = deviceProperties();
    expect(props).not.toHaveProperty('$locale');
    expect(props).not.toHaveProperty('$timezone');
  });

  it('survives Intl throwing', () => {
    jest.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new Error('no intl');
    });
    expect(deviceProperties().$device_type).toBe('Mobile');
  });
});
