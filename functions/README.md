# Cloudflare Pages Functions (getklippa.com)

Serverless request handlers for the getklippa.com site (static assets live in `site/`). They sit at the repository root, not in `site/`, because the Cloudflare Pages project uses an empty Root directory (repo root) with build output `site/`, and Pages resolves the `functions/` directory relative to the Root directory. Endpoints: `POST /api/subscribe` (`api/subscribe.js`) and `GET /api/weather/daily` (`api/weather/daily.js`); shared, non-routed helpers live in `_lib/` (the leading underscore keeps Pages from routing them).

Local dev from the repo root: `npx wrangler pages dev site --kv SUBSCRIBERS --binding TURNSTILE_SECRET=<test-secret>`. The weather route answers 404 there: it exists only on the getklippa.com hostname. Its tests are in `_lib/dailyWeather.test.js`.

## GET /api/weather/daily

Daily highs, lows and rain for the app, from Open-Meteo's paid host, so the paid key never ships in the app (item 18a).

- Query: `latitude`, `longitude` (rounded to two decimals), `past_days` 0 to 92, `forecast_days` 0 to 16. Each exactly once and nothing else, or 400.
- Secret: `OPEN_METEO_API_KEY`, Production only, encrypted. Without it the route answers 503. A changed secret needs a new deployment to take effect.
- Cache: one hour in Cloudflare's cache, per data center, keyed by rounded coordinate and range. `x-klippa-cache` says `HIT` or `MISS`.
- Errors: 502 (Open-Meteo refused or answered badly), 503 (no secret), 504 (over 4 s), always `{"error":"weather_unavailable"}`. The reason is in the live function log as a status only, never the key or coordinate.
- Rate limit: a zone rule in the Cloudflare dashboard, not code. Path equals `/api/weather/daily`, by IP, 20 requests per 10 seconds, Block. The function refuses every other hostname and spelling of the path, because the rule would not see them.
- Known limit: Open-Meteo counts a request over 14 days as several calls (108 days is about 7.7), so one address holding the full rate with new coordinates could use the plan's 1M monthly calls in about a day. Open-Meteo emails at 80, 90 and 100 percent and says it has no hard cutoff today. If that email comes, lower the rule's number first.
- Check the live route: `node scripts/check-weather-endpoint.mjs` (the TestFlight workflow runs it before a build).
- Coverage: on 2026-12-29 the paid host returned nulls before about 55 days back; the free host did not. The nulls are passed on and the app drops those days.
