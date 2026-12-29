// A production build refuses a client-side Open-Meteo key and any endpoint but
// the production one (item 18a).
const { assertWeatherConfig } = require('../../app.config.js') as {
  assertWeatherConfig: (env: Record<string, string | undefined>, url?: string) => void;
};

const production = { EAS_BUILD_PROFILE: 'production' };

describe('weather build guard', () => {
  it('passes a production build with no client key and the shipped endpoint', () => {
    expect(() => assertWeatherConfig(production)).not.toThrow();
    expect(() =>
      assertWeatherConfig({ ...production, EXPO_PUBLIC_OPEN_METEO_API_KEY: ' ' }),
    ).not.toThrow();
  });

  it('refuses the legacy key variable or a renamed one, without printing the value', () => {
    for (const name of ['EXPO_PUBLIC_OPEN_METEO_API_KEY', 'EXPO_PUBLIC_OPENMETEO_KEY']) {
      const run = () => assertWeatherConfig({ ...production, [name]: 'secret-key-123' });
      expect(run).toThrow(name);
      expect(run).not.toThrow('secret-key-123');
    }
  });

  it('refuses any other endpoint', () => {
    for (const url of [
      'http://getklippa.com/api/weather/daily',
      'https://yardwork.pages.dev/api/weather/daily',
      'https://api.open-meteo.com/v1/forecast',
      '',
    ]) {
      expect(() => assertWeatherConfig(production, url)).toThrow('dailyEndpoint.json');
    }
  });

  it('leaves other builds alone', () => {
    for (const profile of [undefined, 'development', 'preview', 'smoke']) {
      expect(() =>
        assertWeatherConfig({ EAS_BUILD_PROFILE: profile, EXPO_PUBLIC_OPEN_METEO_API_KEY: 'k' }, 'x'),
      ).not.toThrow();
    }
  });
});
