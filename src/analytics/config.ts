/**
 * Where usage events and crash reports go.
 *
 * The project token is PostHog's public, write-only ingest key (it can send
 * events and read nothing), the same kind of key a website ships in its page
 * source. It is safe in the bundle and in the repo.
 *
 * The host is PostHog US Cloud, matching the privacy policy ("on servers in
 * the United States"). The project discards client IPs (`anonymize_ips`).
 */
export const POSTHOG_HOST = 'https://us.i.posthog.com';
export const POSTHOG_PROJECT_TOKEN = 'phc_yNsaRGkhREvJYSpEF2yK6vJeynT3TtWJzmXBbGToDvCL';

/**
 * Analytics runs only in a release binary (TestFlight or the store). A dev
 * build and the test runner send nothing and install no error handlers, so
 * development never pollutes the data and tests never touch the network.
 */
export function analyticsEnabled(): boolean {
  return !__DEV__ && process.env.NODE_ENV !== 'test';
}
