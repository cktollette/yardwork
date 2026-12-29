// Asks the live weather endpoint what the app asks, before a TestFlight build
// (.github/workflows/testflight.yml) or by hand: node scripts/check-weather-endpoint.mjs
// Fails unless both ranges come back whole. The point is a public one (downtown
// Kansas City), not anyone's lawn. Prints no response body.
const BASE = 'https://getklippa.com/api/weather/daily';
const PLACE = 'latitude=39.10&longitude=-94.58';

const checks = [
  ['7 days back, 16 ahead', `${PLACE}&past_days=7&forecast_days=16`, 200, 23],
  ['92 days back, 16 ahead', `${PLACE}&past_days=92&forecast_days=16`, 200, 108],
  ['the same again (cache)', `${PLACE}&past_days=92&forecast_days=16`, 200, 108],
  ['an unknown parameter is refused', `${PLACE}&past_days=7&forecast_days=16&hourly=rain`, 400],
];

let failed = 0;
for (const [name, query, status, days] of checks) {
  let result;
  try {
    const res = await fetch(`${BASE}?${query}`, { signal: AbortSignal.timeout(5000) });
    const daily = days && res.ok ? (await res.json()).daily : null;
    const usable = (daily?.time ?? []).filter(
      (_, i) =>
        Number.isFinite(daily.temperature_2m_max?.[i]) &&
        Number.isFinite(daily.temperature_2m_min?.[i]),
    ).length;
    // A day or two can lack a reading at the edges; the app drops those itself.
    const ok = res.status === status && (!days || (daily?.time?.length === days && usable >= days - 2));
    if (!ok) failed += 1;
    const cache = res.headers.get('x-klippa-cache') ?? '-';
    result = `${ok ? 'ok  ' : 'FAIL'} ${name}: status ${res.status}, usable days ${usable}, cache ${cache}`;
  } catch (error) {
    failed += 1;
    result = `FAIL ${name}: ${error?.name ?? 'Error'}`;
  }
  console.log(result);
}
process.exit(failed ? 1 : 0);
