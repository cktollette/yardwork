// Dynamic Expo config. Everything static lives in app.json; this file exists
// only for the @rnmapbox/maps plugin. The SECRET download token is read from
// the RNMAPBOX_MAPS_DOWNLOAD_TOKEN env var directly by the plugin at native
// build time — never inlined here or committed. Expo passes app.json's `expo`
// object in as `config`.
//
// SOURCE-OF-TRUTH GUARDRAIL: native identifiers — ios.bundleIdentifier and
// android.package — live in app.json and MUST NOT be set here. This file does a
// shallow `...config` spread, so any identifier set in the returned object would
// silently override app.json with no error or warning. Since the bundle
// identifier is permanent once registered with Apple, keep it defined in exactly
// one place: app.json.
//
// SOURCE MAP UPLOAD: the posthog-react-native/expo plugin wraps the Xcode
// "Bundle React Native code and images" phase so that a release build uploads
// its Hermes source map to PostHog with the `hog` CLI (a devDependency). If the
// upload fails, the BUILD fails, so the plugin is added only for the
// `production` EAS profile and only when both variables are set (they live in
// the EAS production environment; HOG_PERSONAL_API_KEY is a Secret, readable
// only on the build server). Local, preview, development, and smoke builds
// never get it. US Cloud, so no HOG_HOST. skipOnConflict keeps a rebuild of
// the same bundle from failing on a symbol set that already exists.
function withSourceMapUpload(env = process.env) {
  const enabled =
    env.EAS_BUILD_PROFILE === 'production' &&
    Boolean(env.HOG_PERSONAL_API_KEY) &&
    Boolean(env.HOG_PROJECT_ID);
  return enabled ? [['posthog-react-native/expo', { skipOnConflict: true }]] : [];
}

// PAID WEATHER KEY (item 18a): a store build without EXPO_PUBLIC_OPEN_METEO_API_KEY
// would quietly use Open-Meteo's free, non-commercial host. Fail that build on
// the EAS worker (EAS_BUILD is set there, with the environment's variables), not
// at runtime: preview, development and smoke builds never have the key.
function assertOpenMeteoKey(env = process.env) {
  const storeBuild = env.EAS_BUILD === 'true' && env.EAS_BUILD_PROFILE === 'production';
  if (storeBuild && !(env.EXPO_PUBLIC_OPEN_METEO_API_KEY ?? '').trim()) {
    throw new Error(
      'EXPO_PUBLIC_OPEN_METEO_API_KEY is not set for this production build. ' +
        'Add it in expo.dev > Environment variables (production).',
    );
  }
}

module.exports = ({ config }) => {
  assertOpenMeteoKey();
  return {
    ...config,
    // expo-location is added WITHOUT a config object on purpose: with no message
    // prop the plugin leaves NSLocationWhenInUseUsageDescription to whatever
    // ios.infoPlist in app.json already sets, keeping that key in exactly one
    // place (same single-source-of-truth guardrail as the native identifiers).
    plugins: [
      ...(config.plugins ?? []),
      '@rnmapbox/maps',
      'expo-location',
      ...withSourceMapUpload(),
    ],
  };
};
module.exports.withSourceMapUpload = withSourceMapUpload;
module.exports.assertOpenMeteoKey = assertOpenMeteoKey;
