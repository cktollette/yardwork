import {
  DAILY_WEATHER_ENDPOINT,
  MAX_FORECAST_DAYS,
  MAX_PAST_DAYS,
  OpenMeteoDailyTemperatureService,
  parseDailyTemperatures,
} from './OpenMeteoDailyTemperatureService';

/** A well-formed Open-Meteo forecast body with a daily block. */
function okBody(daily: Record<string, unknown> = {}) {
  return {
    latitude: 33.1,
    longitude: -96.8,
    daily: {
      time: ['2026-12-12', '2026-12-13', '2026-12-14'],
      temperature_2m_max: [61.2, 58.4, 64.9],
      temperature_2m_min: [40.1, 38.0, 44.6],
      ...daily,
    },
  };
}

const originalFetch = globalThis.fetch;

function mockFetch(response: unknown) {
  globalThis.fetch = jest.fn().mockResolvedValue(response) as unknown as typeof fetch;
  return globalThis.fetch as unknown as jest.Mock;
}

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('OpenMeteoDailyTemperatureService', () => {
  it('returns each day oldest first with its high and low in F', async () => {
    mockFetch({ ok: true, json: async () => okBody() });
    const days = await new OpenMeteoDailyTemperatureService().getDailyTemperatures(
      33.104871,
      -96.795512,
      { pastDays: 2, forecastDays: 1 },
    );
    expect(days).toEqual([
      { date: '2026-12-12', highF: 61.2, lowF: 40.1 },
      { date: '2026-12-13', highF: 58.4, lowF: 38.0 },
      { date: '2026-12-14', highF: 64.9, lowF: 44.6 },
    ]);
  });

  it("asks only Klippa's endpoint, for a coordinate rounded to about 1 km", async () => {
    const fetchMock = mockFetch({ ok: true, json: async () => okBody() });
    await new OpenMeteoDailyTemperatureService().getDailyTemperatures(33.104871, -96.795512, {
      pastDays: 10,
      forecastDays: 3,
    });
    // The whole URL: nothing else, identifying or secret, goes along.
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://getklippa.com/api/weather/daily' +
        '?latitude=33.10&longitude=-96.80&past_days=10&forecast_days=3',
    );
    expect(Object.keys(fetchMock.mock.calls[0][1])).toEqual(['signal']);
  });

  it('clamps the range to the provider limits and to whole days', async () => {
    const fetchMock = mockFetch({ ok: true, json: async () => okBody() });
    await new OpenMeteoDailyTemperatureService().getDailyTemperatures(33, -96, {
      pastDays: 400,
      forecastDays: 30.7,
    });
    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).toContain(`past_days=${MAX_PAST_DAYS}`);
    expect(url).toContain(`forecast_days=${MAX_FORECAST_DAYS}`);

    await new OpenMeteoDailyTemperatureService().getDailyTemperatures(33, -96, {
      pastDays: -3,
      forecastDays: 2.9,
    });
    const second = fetchMock.mock.calls[1][0] as string;
    expect(second).toContain('past_days=0');
    expect(second).toContain('forecast_days=2');
  });

  it('an empty range returns no days without a request', async () => {
    const fetchMock = mockFetch({ ok: true, json: async () => okBody() });
    const days = await new OpenMeteoDailyTemperatureService().getDailyTemperatures(33, -96, {
      pastDays: 0,
      forecastDays: 0,
    });
    expect(days).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns null without a request for a non-finite coordinate', async () => {
    const fetchMock = mockFetch({ ok: true, json: async () => okBody() });
    const service = new OpenMeteoDailyTemperatureService();
    expect(await service.getDailyTemperatures(NaN, -96, { pastDays: 1, forecastDays: 1 })).toBeNull();
    expect(
      await service.getDailyTemperatures(33, Infinity, { pastDays: 1, forecastDays: 1 }),
    ).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([401, 429, 502, 503, 504])(
    'returns null and dev-logs on a %i, with no second request anywhere',
    async (status) => {
      const fetchMock = mockFetch({ ok: false, status, json: async () => ({}) });
      const days = await new OpenMeteoDailyTemperatureService().getDailyTemperatures(33, -96, {
        pastDays: 1,
        forecastDays: 1,
      });
      expect(days).toBeNull();
      expect(console.warn).toHaveBeenCalledWith(expect.stringContaining(String(status)));
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it('reads the full 92-day Yard Report range', async () => {
    const time = Array.from({ length: 108 }, (_, i) =>
      new Date(Date.UTC(2026, 8, 28 + i)).toISOString().slice(0, 10),
    );
    mockFetch({
      ok: true,
      json: async () => ({
        daily: {
          time,
          temperature_2m_max: time.map(() => 70),
          temperature_2m_min: time.map(() => 50),
          precipitation_sum: time.map(() => 0),
        },
      }),
    });
    const days = await new OpenMeteoDailyTemperatureService().getDailyTemperatures(33, -96, {
      pastDays: MAX_PAST_DAYS,
      forecastDays: MAX_FORECAST_DAYS,
    });
    expect(days).toHaveLength(108);
  });

  it('returns null on a network rejection or a non-JSON body', async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new TypeError('Network request failed'));
    const service = new OpenMeteoDailyTemperatureService();
    expect(await service.getDailyTemperatures(33, -96, { pastDays: 1, forecastDays: 1 })).toBeNull();
    expect(console.warn).toHaveBeenLastCalledWith(expect.stringContaining('Network request failed'));

    mockFetch({
      ok: true,
      json: async () => {
        throw new SyntaxError('Unexpected token <');
      },
    });
    expect(await service.getDailyTemperatures(33, -96, { pastDays: 1, forecastDays: 1 })).toBeNull();
    expect(console.warn).toHaveBeenLastCalledWith(expect.stringContaining('Unexpected token'));
  });

  it('a 200 with no usable day is null (no data), not an empty list', async () => {
    mockFetch({
      ok: true,
      json: async () =>
        okBody({ temperature_2m_max: [null, null, null], temperature_2m_min: [40, 41, 42] }),
    });
    const days = await new OpenMeteoDailyTemperatureService().getDailyTemperatures(33, -96, {
      pastDays: 2,
      forecastDays: 1,
    });
    expect(days).toBeNull();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('malformed'));
  });

  it('times out a hung request and returns null', async () => {
    jest.useFakeTimers();
    globalThis.fetch = jest.fn(
      (_url: string, init: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => {
            const e = new Error('Aborted');
            e.name = 'AbortError';
            reject(e);
          });
        }),
    ) as unknown as typeof fetch;
    const pending = new OpenMeteoDailyTemperatureService().getDailyTemperatures(33, -96, {
      pastDays: 1,
      forecastDays: 1,
    });
    jest.advanceTimersByTime(5000);
    expect(await pending).toBeNull();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('timed out'));
  });
});

it('the endpoint is the production one', () => {
  expect(DAILY_WEATHER_ENDPOINT).toBe('https://getklippa.com/api/weather/daily');
});

describe('parseDailyTemperatures', () => {
  it('drops a day with a missing value, a bad date, or a high below its low, and keeps the rest', () => {
    const days = parseDailyTemperatures(
      okBody({
        time: ['2026-12-10', '2026-12-11', 'Dec 12', '2026-12-13', '2026-12-14'],
        temperature_2m_max: [60, null, 61, 50, 'hot'],
        temperature_2m_min: [40, 39, 41, 55, 42],
      }),
    );
    expect(days).toEqual([{ date: '2026-12-10', highF: 60, lowF: 40 }]);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('dropped 4 day'));
  });

  it('sorts days oldest first', () => {
    const days = parseDailyTemperatures(
      okBody({
        time: ['2026-12-14', '2026-12-12'],
        temperature_2m_max: [64, 61],
        temperature_2m_min: [44, 40],
      }),
    );
    expect(days?.map((d) => d.date)).toEqual(['2026-12-12', '2026-12-14']);
  });

  it('is null for a body without a usable daily block', () => {
    expect(parseDailyTemperatures(null)).toBeNull();
    expect(parseDailyTemperatures({})).toBeNull();
    expect(parseDailyTemperatures({ daily: { time: ['2026-12-14'] } })).toBeNull();
    expect(
      parseDailyTemperatures(
        okBody({ temperature_2m_max: [60], temperature_2m_min: [40, 41, 42] }),
      ),
    ).toBeNull();
  });

  describe('rain (D-117)', () => {
    it('adds each day\'s rain in inches when the provider gives it', () => {
      expect(parseDailyTemperatures(okBody({ precipitation_sum: [0, 0.42, null] }))).toEqual([
        { date: '2026-12-12', highF: 61.2, lowF: 40.1, rainIn: 0 },
        { date: '2026-12-13', highF: 58.4, lowF: 38.0, rainIn: 0.42 },
        { date: '2026-12-14', highF: 64.9, lowF: 44.6 },
      ]);
    });

    it('a negative or non-numeric amount is left out, never read as dry', () => {
      const days = parseDailyTemperatures(okBody({ precipitation_sum: [-1, 'wet', 0.1] }));
      expect(days?.map((d) => d.rainIn)).toEqual([undefined, undefined, 0.1]);
    });

    it('a misshapen rain block costs only the rain', () => {
      for (const precipitation_sum of [[0.1], 'lots', { a: 1 }]) {
        const days = parseDailyTemperatures(okBody({ precipitation_sum }));
        expect(days).toHaveLength(3);
        expect(days?.some((d) => 'rainIn' in d)).toBe(false);
      }
    });
  });
});

