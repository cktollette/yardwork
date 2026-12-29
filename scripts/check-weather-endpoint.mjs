// Asks the live weather endpoint what the app asks, before a TestFlight build
// (.github/workflows/testflight.yml) or by hand: node scripts/check-weather-endpoint.mjs
// Fails unless both ranges come back with every recent and forecast day. The point is a public one (downtown
// Kansas City), not anyone's lawn. Prints no response body.
const BASE = 'https://getklippa.com/api/weather/daily';
const PLACE = 'latitude=39.10&longitude=-94.58';

const checks = [
  ['7 days back, 16 ahead', `${PLACE}&past_days=7&forecast_days=16`, 200, 23],
  ['92 days back, 16 ahead', `${PLACE}&past_days=92&forecast_days=16`, 200, 108],
  ['the same again (cache)', `${PLACE}&past_days=92&forecast_days=16`, 200, 108],
  ['an unknown parameter is refused', `${PLACE}&past_days=7&forecast_days=16&hourly=rain`, 400],
];

async function check(name, query, status, days) {
  try {
    const res = await fetch(`${BASE}?${query}`, { signal: AbortSignal.timeout(5000) });
    const daily = days && res.ok ? (await res.json()).daily : null;
    const usable = (_, i) =>
      Number.isFinite(daily.temperature_2m_max?.[i]) &&
      Number.isFinite(daily.temperature_2m_min?.[i]);
    const time = daily?.time ?? [];
    const count = time.filter(usable).length;
    // The 30 days back and 14 ahead that the Grass growth card leans on must have
    // no hole. Older days may: Open-Meteo's paid host had no data past about 55
    // days when first checked (2026-12-29), and the app counts from the first day
    // it has. That is printed, not failed. The last forecast day may be partial.
    const recent = time.map((_, i) => i).slice(-46, -1);
    const ok =
      res.status === status &&
      (!days || (time.length === days && recent.every((i) => usable(null, i))));
    const cache = res.headers.get('x-klippa-cache') ?? '-';
    return { ok, line: `${name}: status ${res.status}, usable days ${count} of ${time.length}, cache ${cache}` };
  } catch (error) {
    return { ok: false, line: `${name}: ${error?.name ?? 'Error'}` };
  }
}

let failed = false;
for (const args of checks) {
  let result = await check(...args);
  if (!result.ok) {
    // One slow answer should not cost the weekly build.
    console.log(`retrying ${result.line}`);
    await new Promise((resolve) => setTimeout(resolve, 5000));
    result = await check(...args);
  }
  if (!result.ok) failed = true;
  console.log(`${result.ok ? 'ok  ' : 'FAIL'} ${result.line}`);
}
process.exitCode = failed ? 1 : 0;
