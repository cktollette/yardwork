// Daily weather proxy: everything behind GET /api/weather/daily. Lives in _lib
// because Pages would route a test file placed beside the handler.
//
// The paid Open-Meteo key exists only here, as the production-only encrypted
// Pages secret OPEN_METEO_API_KEY. The upstream URL is built from scratch out
// of four validated values, so no client header, URL, or extra parameter ever
// reaches Open-Meteo, and nothing about the upstream (key, URL, error body)
// ever reaches a client or a log line.

const HOST = 'getklippa.com';
const PATH = '/api/weather/daily';
const UPSTREAM = 'https://customer-api.open-meteo.com/v1/forecast';
const PARAMS = ['latitude', 'longitude', 'past_days', 'forecast_days'];

export const CACHE_SECONDS = 3600;
/** Covers headers and body. Under the app's own 5 s deadline, so it gets our answer. */
export const UPSTREAM_TIMEOUT_MS = 4000;

const DECIMAL = /^-?\d{1,3}(\.\d{1,15})?$/;
const WHOLE = /^(0|[1-9]\d?)$/;

function json(status, body, headers = {}) {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      // The app keeps its own copy; no browser or phone HTTP cache should.
      'cache-control': 'no-store',
      ...headers,
    },
  });
}

const fail = (status, error, headers) => json(status, { error }, headers);

/** Same rounding as the app's coarseCoordinate: two decimals, never `-0.00`. */
function coordinate(raw, limit) {
  if (!DECIMAL.test(raw)) return null;
  const value = Number(raw);
  if (Math.abs(value) > limit) return null;
  const rounded = (Math.sign(value) * Math.round(Math.abs(value) * 100)) / 100;
  return (rounded === 0 ? 0 : rounded).toFixed(2);
}

function days(raw, max) {
  return WHOLE.test(raw) && Number(raw) <= max ? Number(raw) : null;
}

/** The four canonical values, or null unless each is present once, valid, and alone. */
export function parseQuery(searchParams) {
  const keys = [...searchParams.keys()];
  if (keys.length !== PARAMS.length || !PARAMS.every((p) => keys.includes(p))) return null;
  const query = {
    latitude: coordinate(searchParams.get('latitude'), 90),
    longitude: coordinate(searchParams.get('longitude'), 180),
    pastDays: days(searchParams.get('past_days'), 92),
    forecastDays: days(searchParams.get('forecast_days'), 16),
  };
  if (Object.values(query).includes(null)) return null;
  // No days at all: nothing to ask, and not worth a paid call.
  if (query.pastDays === 0 && query.forecastDays === 0) return null;
  return query;
}

/** One cache entry per rounded coordinate and range. Never contains the key. */
export function cacheKey({ latitude, longitude, pastDays, forecastDays }) {
  return `https://${HOST}/_cache/weather/daily/v1/${latitude}/${longitude}/${pastDays}/${forecastDays}`;
}

function upstreamUrl({ latitude, longitude, pastDays, forecastDays }, key) {
  // timezone=auto: days are the lawn's local calendar days, not GMT ones.
  return (
    `${UPSTREAM}?latitude=${latitude}&longitude=${longitude}` +
    '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum' +
    '&temperature_unit=fahrenheit&precipitation_unit=inch&timezone=auto' +
    `&past_days=${pastDays}&forecast_days=${forecastDays}&apikey=${encodeURIComponent(key)}`
  );
}

const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * The upstream `daily` block with only the four fields we asked for, or null
 * when it is unusable. A null reading inside a good block is passed on: the
 * app drops that day itself.
 */
export function pickDaily(data) {
  const daily = data?.daily;
  const { time, temperature_2m_max: max, temperature_2m_min: min, precipitation_sum: rain } =
    daily ?? {};
  if (![time, max, min].every(Array.isArray)) return null;
  if (time.length === 0 || max.length !== time.length || min.length !== time.length) return null;
  if (!time.every((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))) return null;
  if (!time.some((_, i) => isNumber(max[i]) && isNumber(min[i]))) return null;
  const numbers = (list) => list.map((v) => (isNumber(v) ? v : null));
  return {
    daily: {
      time,
      temperature_2m_max: numbers(max),
      temperature_2m_min: numbers(min),
      // Rain is optional in the app: a bad block costs only the rain.
      ...(Array.isArray(rain) && rain.length === time.length
        ? { precipitation_sum: numbers(rain) }
        : {}),
    },
  };
}

// Status or a fixed word only: never the URL, the coordinate, or an error's own
// message (a fetch error can quote the URL, key included).
const log = (what) => console.error(`[weather] ${what}`);

async function askUpstream(query, key) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetch(upstreamUrl(query, key), {
      headers: { accept: 'application/json' },
      // Never follow: a redirect would carry the key to another address.
      redirect: 'manual',
      signal: controller.signal,
    });
    if (res.status !== 200) {
      log(`upstream status ${res.status}`);
      void res.body?.cancel().catch(() => {});
      return { error: fail(502, 'weather_unavailable') };
    }
    const picked = pickDaily(await res.json());
    if (!picked) {
      log('upstream body unusable');
      return { error: fail(502, 'weather_unavailable') };
    }
    return { body: JSON.stringify(picked) };
  } catch {
    const timedOut = controller.signal.aborted;
    log(timedOut ? 'upstream timeout' : 'upstream request failed');
    return { error: fail(timedOut ? 504 : 502, 'weather_unavailable') };
  } finally {
    clearTimeout(timer);
  }
}

export async function handleDailyWeather({ request, env, waitUntil }) {
  const url = new URL(request.url);
  // The rate limiting rule lives on the getklippa.com zone and matches this
  // exact path. Any other way in (pages.dev, a preview, a trailing slash, an
  // encoded path) would skip it, so it does not exist here.
  if (url.hostname !== HOST || url.pathname !== PATH) return fail(404, 'not_found');
  if (request.method !== 'GET') return fail(405, 'method_not_allowed', { allow: 'GET' });
  const query = parseQuery(url.searchParams);
  if (!query) return fail(400, 'bad_request');

  const cache = globalThis.caches?.default;
  const cacheId = cacheKey(query);
  try {
    const hit = await cache?.match(cacheId);
    if (hit) return json(200, await hit.text(), { 'x-klippa-cache': 'HIT' });
  } catch {
    log('cache read failed');
  }

  const key = (env.OPEN_METEO_API_KEY ?? '').trim();
  if (!key) {
    log('OPEN_METEO_API_KEY is not set');
    return fail(503, 'weather_unavailable');
  }

  const { error, body } = await askUpstream(query, key);
  if (error) return error;
  if (cache) {
    const stored = json(200, body, { 'cache-control': `public, max-age=${CACHE_SECONDS}` });
    waitUntil(cache.put(cacheId, stored).catch(() => log('cache write failed')));
  }
  return json(200, body, { 'x-klippa-cache': 'MISS' });
}
