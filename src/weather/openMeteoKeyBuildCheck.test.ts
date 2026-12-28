// A store build without the paid weather key fails on the EAS worker (item 18a);
// no other build needs the key.
const appConfig = require('../../app.config.js') as {
  assertOpenMeteoKey: (env: Record<string, string | undefined>) => void;
};

const store = { EAS_BUILD: 'true', EAS_BUILD_PROFILE: 'production' };

describe('Open-Meteo key build check', () => {
  it('fails a production build on EAS with no key, or a blank one', () => {
    expect(() => appConfig.assertOpenMeteoKey(store)).toThrow('EXPO_PUBLIC_OPEN_METEO_API_KEY');
    expect(() =>
      appConfig.assertOpenMeteoKey({ ...store, EXPO_PUBLIC_OPEN_METEO_API_KEY: '  ' }),
    ).toThrow();
  });

  it('passes with the key, and never checks other builds', () => {
    const key = { EXPO_PUBLIC_OPEN_METEO_API_KEY: 'k' };
    expect(() => appConfig.assertOpenMeteoKey({ ...store, ...key })).not.toThrow();
    for (const env of [
      { EAS_BUILD_PROFILE: 'production' }, // eas-cli resolving config off the worker
      { ...store, EAS_BUILD_PROFILE: 'preview' },
      { ...store, EAS_BUILD_PROFILE: 'smoke' },
      {},
    ]) {
      expect(() => appConfig.assertOpenMeteoKey(env)).not.toThrow();
    }
  });
});
