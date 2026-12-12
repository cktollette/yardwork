// The source map upload plugin fails the build when its upload fails, so it
// must only ever be added for a production EAS build that has both variables.
const appConfig = require('../../app.config.js') as {
  (input: { config: { plugins?: unknown[] } }): { plugins: unknown[] };
  withSourceMapUpload: (env: Record<string, string | undefined>) => unknown[];
};

const PLUGIN = ['posthog-react-native/expo', { skipOnConflict: true }];
const full = { EAS_BUILD_PROFILE: 'production', HOG_PERSONAL_API_KEY: 'k', HOG_PROJECT_ID: '1' };

describe('source map upload plugin', () => {
  it('is added for a production build with both variables', () => {
    expect(appConfig.withSourceMapUpload(full)).toEqual([PLUGIN]);
  });

  it.each([
    ['a local build (no profile)', { ...full, EAS_BUILD_PROFILE: undefined }],
    ['the smoke profile', { ...full, EAS_BUILD_PROFILE: 'smoke' }],
    ['the preview profile', { ...full, EAS_BUILD_PROFILE: 'preview' }],
    ['a missing key', { ...full, HOG_PERSONAL_API_KEY: undefined }],
    ['an empty key', { ...full, HOG_PERSONAL_API_KEY: '' }],
    ['a missing project id', { ...full, HOG_PROJECT_ID: undefined }],
  ])('is left out for %s', (_label, env) => {
    expect(appConfig.withSourceMapUpload(env)).toEqual([]);
  });

  it('keeps the other plugins and leaves upload out of a plain config read', () => {
    const before = { ...process.env };
    delete process.env.EAS_BUILD_PROFILE;
    try {
      const { plugins } = appConfig({ config: { plugins: ['a'] } });
      expect(plugins).toEqual(['a', '@rnmapbox/maps', 'expo-location']);
    } finally {
      process.env = before;
    }
  });
});
