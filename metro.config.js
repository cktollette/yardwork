// Metro config. Expo's defaults, plus the PostHog serializer step that writes a
// chunk id into each production bundle (`globalThis._posthogChunkIds`). The app's
// crash reports read it (src/analytics/exception.ts `chunkIdsByFile`) and send it
// on each frame, so PostHog can match the frame to the Hermes source map that the
// `posthog-react-native/expo` plugin uploads at build time (see app.config.js).
// The snippet is skipped for dev-server bundles and adds no other runtime code.
const { getPostHogExpoConfig } = require('posthog-react-native/metro');

module.exports = getPostHogExpoConfig(__dirname);
