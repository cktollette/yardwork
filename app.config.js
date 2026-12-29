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

// WEATHER GUARD (item 18a): Expo inlines every EXPO_PUBLIC_ variable the code
// reads into the shipped app, so the paid Open-Meteo key must never sit in one.
// It lives only in Cloudflare (functions/api/weather/daily.js). A production
// build fails if such a variable is set again, or if the app's weather endpoint
// is anything but the production one.
const WEATHER_ENDPOINT = 'https://getklippa.com/api/weather/daily';

function assertWeatherConfig(env = process.env, url = require('./src/weather/dailyEndpoint.json').url) {
  if (env.EAS_BUILD_PROFILE !== 'production') return;
  const leaked = Object.keys(env).filter(
    (name) => /^EXPO_PUBLIC_.*OPEN_?METEO/i.test(name) && (env[name] ?? '').trim(),
  );
  if (leaked.length > 0) {
    throw new Error(
      `${leaked.join(', ')} is set for this production build and could ship in the app. ` +
        'Delete it in expo.dev > Environment variables. The key belongs in Cloudflare only.',
    );
  }
  if (url !== WEATHER_ENDPOINT) {
    throw new Error(`src/weather/dailyEndpoint.json must be ${WEATHER_ENDPOINT} for a production build.`);
  }
}

module.exports = ({ config }) => {
  assertWeatherConfig();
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
module.exports.assertWeatherConfig = assertWeatherConfig;
