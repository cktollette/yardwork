/** @jest-environment node */
import { onRequest } from '../api/weather/daily.js';
import { CACHE_SECONDS, UPSTREAM_TIMEOUT_MS, cacheKey, parseQuery } from './dailyWeather.js';

const KEY = 'secret-key-123';
const BASE = 'https://getklippa.com/api/weather/daily';
const GOOD = 'latitude=39.10&longitude=-94.58&past_days=7&forecast_days=16';

function upstreamBody(count) {
  const time = Array.from({ length: count }, (_, i) =>
    new Date(Date.UTC(2026, 8, 28 + i)).toISOString().slice(0, 10),
  );
  return {
    latitude: 39.1,
    generationtime_ms: 0.2,
    timezone: 'America/Chicago',
    daily: {
      time,
      temperature_2m_max: time.map(() => 71.5),
      temperature_2m_min: time.map(() => 50.1),
      precipitation_sum: time.map(() => 0.12),
    },
  };
}

const reply = (status, body) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

/** Stands in for Cloudflare's caches.default. */
function fakeCache() {
  const store = new Map();
  return {
    store,
    match: jest.fn(async (id) => store.get(id)?.clone()),
    put: jest.fn(async (id, res) => void store.set(id, res)),
  };
}

const originals = { fetch: globalThis.fetch, caches: globalThis.caches };
let cache;

beforeEach(() => {
  cache = fakeCache();
  globalThis.caches = { default: cache };
  globalThis.fetch = jest.fn(async () => reply(200, upstreamBody(23)));
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  Object.assign(globalThis, originals);
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function call(url = `${BASE}?${GOOD}`, { init, env = { OPEN_METEO_API_KEY: KEY } } = {}) {
  const waits = [];
  const res = await onRequest({
    request: new Request(url, init),
    env,
    waitUntil: (p) => waits.push(p),
  });
  await Promise.all(waits);
  return res;
}

const logged = () => console.error.mock.calls.flat().join(' ');

/** No client-visible or logged trace of the key or the upstream. */
async function expectRedacted(res) {
  const seen = (await res.text()) + JSON.stringify([...res.headers]) + logged();
  expect(seen).not.toContain(KEY);
  expect(seen).not.toMatch(/open-meteo\.com|apikey|39\.1|94\.58/i);
}

describe('GET /api/weather/daily', () => {
  it('asks the paid host for the fixed variables and returns the daily block', async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ daily: upstreamBody(23).daily });

    const asked = new URL(globalThis.fetch.mock.calls[0][0]);
    expect(asked.origin + asked.pathname).toBe('https://customer-api.open-meteo.com/v1/forecast');
    expect(Object.fromEntries(asked.searchParams)).toEqual({
      latitude: '39.10',
      longitude: '-94.58',
      daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum',
      temperature_unit: 'fahrenheit',
      precipitation_unit: 'inch',
      timezone: 'auto',
      past_days: '7',
      forecast_days: '16',
      apikey: KEY,
    });
  });

  it('serves the 92-day Yard Report range', async () => {
    globalThis.fetch.mockResolvedValue(reply(200, upstreamBody(108)));
    const res = await call(`${BASE}?latitude=39.1&longitude=-94.58&past_days=92&forecast_days=16`);
    expect(res.status).toBe(200);
    expect((await res.json()).daily.time).toHaveLength(108);
  });

  it('forwards no client header and never follows a redirect', async () => {
    await call(undefined, {
      init: { headers: { 'cf-connecting-ip': '203.0.113.9', cookie: 'a=b', 'x-id': 'z' } },
    });
    const init = globalThis.fetch.mock.calls[0][1];
    expect(init.headers).toEqual({ accept: 'application/json' });
    expect(init.redirect).toBe('manual');
  });

  it.each([
    ['nothing', ''],
    ['a missing parameter', 'latitude=39.1&longitude=-94.58&past_days=7'],
    ['a duplicate', `${GOOD}&latitude=40`],
    ['a duplicate in place of another', 'latitude=1&latitude=2&past_days=7&forecast_days=1'],
    ['an unknown parameter', `${GOOD}&hourly=rain`],
    ['a client key', `${GOOD}&apikey=x`],
    ['a list of latitudes', 'latitude=39.1,40.1&longitude=-94.58&past_days=7&forecast_days=16'],
    ['NaN', 'latitude=NaN&longitude=-94.58&past_days=7&forecast_days=16'],
    ['Infinity', 'latitude=39.1&longitude=Infinity&past_days=7&forecast_days=16'],
    ['an exponent', 'latitude=1e1&longitude=-94.58&past_days=7&forecast_days=16'],
    ['an empty value', 'latitude=&longitude=-94.58&past_days=7&forecast_days=16'],
    ['a latitude out of bounds', 'latitude=90.01&longitude=-94.58&past_days=7&forecast_days=16'],
    ['a longitude out of bounds', 'latitude=39.1&longitude=-180.5&past_days=7&forecast_days=16'],
    ['93 past days', 'latitude=39.1&longitude=-94.58&past_days=93&forecast_days=16'],
    ['17 forecast days', 'latitude=39.1&longitude=-94.58&past_days=7&forecast_days=17'],
    ['negative days', 'latitude=39.1&longitude=-94.58&past_days=-1&forecast_days=16'],
    ['fractional days', 'latitude=39.1&longitude=-94.58&past_days=7.5&forecast_days=16'],
    ['no days at all', 'latitude=39.1&longitude=-94.58&past_days=0&forecast_days=0'],
  ])('rejects %s without a paid call', async (_name, query) => {
    const res = await call(`${BASE}?${query}`);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'bad_request' });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('exists only at the exact path on the production hostname', async () => {
    for (const url of [
      `https://yardwork.pages.dev/api/weather/daily?${GOOD}`,
      `https://abc123.yardwork.pages.dev/api/weather/daily?${GOOD}`,
      `https://www.getklippa.com/api/weather/daily?${GOOD}`,
      `${BASE}/?${GOOD}`,
      `https://getklippa.com/api/weather/%64aily?${GOOD}`,
    ]) {
      expect((await call(url)).status).toBe(404);
    }
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('allows only GET', async () => {
    const res = await call(undefined, { init: { method: 'POST' } });
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('GET');
  });
});

describe('cache', () => {
  it('reuses one answer for coordinates that round the same, for about an hour', async () => {
    const first = await call(
      `${BASE}?latitude=39.1012&longitude=-94.5791&past_days=7&forecast_days=16`,
    );
    const second = await call(
      `${BASE}?forecast_days=16&past_days=7&longitude=-94.58&latitude=39.1`,
    );
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(first.headers.get('x-klippa-cache')).toBe('MISS');
    expect(second.headers.get('x-klippa-cache')).toBe('HIT');
    expect(second.headers.get('cache-control')).toBe('no-store');
    expect(await second.text()).toBe(await first.text());

    const [[id, stored]] = [...cache.store];
    expect(id).not.toContain(KEY);
    expect(stored.headers.get('cache-control')).toBe(`public, max-age=${CACHE_SECONDS}`);
  });

  it('keeps different places and ranges apart, and has no negative zero', () => {
    const id = (q) => cacheKey(parseQuery(new URLSearchParams(q)));
    expect(id(GOOD)).not.toBe(id(GOOD.replace('past_days=7', 'past_days=8')));
    expect(id(GOOD)).not.toBe(id(GOOD.replace('39.10', '39.11')));
    expect(id('latitude=-0.001&longitude=0&past_days=1&forecast_days=1')).toContain('/0.00/0.00/');
  });

  it('never stores a failure', async () => {
    globalThis.fetch.mockResolvedValue(reply(200, { daily: { time: [] } }));
    expect((await call()).status).toBe(502);
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('a broken cache costs only the cache', async () => {
    cache.match.mockRejectedValue(new Error('down'));
    cache.put.mockRejectedValue(new Error('down'));
    expect((await call()).status).toBe(200);
  });
});

describe('failures', () => {
  it('without the secret it is unavailable and asks nobody', async () => {
    for (const env of [{}, { OPEN_METEO_API_KEY: '  ' }]) {
      const res = await call(undefined, { env });
      expect(res.status).toBe(503);
      await expectRedacted(res);
    }
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it.each([400, 401, 403, 429, 500, 302])('hides an upstream %i', async (status) => {
    globalThis.fetch.mockResolvedValue(
      reply(status, `{"error":true,"reason":"bad apikey ${KEY} at 39.10"}`),
    );
    const res = await call();
    expect(res.status).toBe(502);
    expect(logged()).toContain(String(status));
    await expectRedacted(res);
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('hides a network error that quotes the URL, and a non-JSON body', async () => {
    globalThis.fetch.mockRejectedValueOnce(
      new Error(`failed: https://customer-api.open-meteo.com/?apikey=${KEY}`),
    );
    const res = await call();
    expect(res.status).toBe(502);
    await expectRedacted(res);

    globalThis.fetch.mockResolvedValueOnce(reply(200, `<html>${KEY}</html>`));
    const second = await call();
    expect(second.status).toBe(502);
    await expectRedacted(second);
  });

  it('gives up on a hung upstream before the app does', async () => {
    expect(UPSTREAM_TIMEOUT_MS).toBeLessThan(5000);
    jest.useFakeTimers();
    globalThis.fetch.mockImplementation(
      (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error(`aborted ${KEY}`)));
        }),
    );
    const pending = call();
    await jest.advanceTimersByTimeAsync(UPSTREAM_TIMEOUT_MS);
    const res = await pending;
    expect(res.status).toBe(504);
    await expectRedacted(res);
  });
});
