import AsyncStorage from '@react-native-async-storage/async-storage';
import { CONSENT_KEY } from './consent';
import { INSTALL_ID_KEY, getInstallId, resetInstallIdCacheForTests } from './installId';
import {
  CURRENT_QUEUE_VERSION,
  FLUSH_AT,
  FLUSH_DELAY_MS,
  MAX_EXCEPTIONS_PER_LAUNCH,
  RETRY_BASE_MS,
  RETRY_MAX_MS,
  MAX_BATCH,
  MAX_QUEUE,
  PostHogAnalyticsService,
  QUEUE_KEY,
  REQUEST_TIMEOUT_MS,
} from './PostHogAnalyticsService';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const HOST = 'https://ph.test';
const TOKEN = 'phc_test';
const DEVICE = {
  $device_type: 'Mobile',
  $os_name: 'iOS',
  $os_version: '18.2',
  $app_version: '1.0.0',
  $app_build: '18',
  $locale: 'en-US',
  $timezone: 'America/Chicago',
};

/** Every property key any request may carry, apart from the event's own. */
const ENVELOPE_KEYS = [
  ...Object.keys(DEVICE),
  '$lib',
  '$geoip_disable',
  '$process_person_profile',
];

function makeService(enabled = true) {
  return new PostHogAnalyticsService({ enabled, host: HOST, token: TOKEN, device: () => DEVICE });
}

type FetchMock = jest.Mock<Promise<{ ok: boolean; status: number }>, [string, RequestInit]>;
let fetchMock: FetchMock;

function respond(status: number) {
  return Promise.resolve({ ok: status >= 200 && status < 300, status });
}

function sentBody(call = 0) {
  return JSON.parse(fetchMock.mock.calls[call][1].body as string) as {
    api_key: string;
    batch: Array<{
      uuid: string;
      event: string;
      distinct_id: string;
      timestamp: string;
      properties: Record<string, unknown>;
    }>;
  };
}

async function storedQueue(): Promise<Array<{ event: string }>> {
  const raw = await AsyncStorage.getItem(QUEUE_KEY);
  return raw == null ? [] : JSON.parse(raw).events;
}

/** Let queued promise chains (including the mock storage's) settle. */
async function settle() {
  for (let i = 0; i < 5000; i += 1) await Promise.resolve();
}

const opened = { name: 'Application Opened', properties: { from_background: false } } as const;

beforeEach(async () => {
  jest.useFakeTimers();
  await AsyncStorage.clear();
  resetInstallIdCacheForTests();
  fetchMock = jest.fn((_url: string, _init: RequestInit) => respond(200));
  (globalThis as { fetch: unknown }).fetch = fetchMock;
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('disabled (development and tests)', () => {
  it('queues nothing, stores nothing, and never calls the network', async () => {
    const service = makeService(false);
    service.track(opened);
    await service.captureException(new Error('x'), { fatal: true, mechanism: 'global_handler' });
    await service.flush();
    await settle();
    jest.advanceTimersByTime(FLUSH_DELAY_MS * 2);
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
  });
});

describe('what is sent', () => {
  it('posts a batch to the capture endpoint with the token and the install id', async () => {
    const service = makeService();
    service.track({
      name: 'mow_saved',
      properties: { job: 'mow', has_photo: true, tool_count: 2, has_hoc: true, has_notes: false },
    });
    await settle();
    await service.flush();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${HOST}/batch/`);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });

    const body = sentBody();
    expect(body.api_key).toBe(TOKEN);
    expect(body.batch).toHaveLength(1);
    const [event] = body.batch;
    expect(event.event).toBe('mow_saved');
    expect(event.distinct_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(event.uuid).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Date(event.timestamp).toISOString()).toBe(event.timestamp);
    expect(event.properties).toEqual({
      job: 'mow',
      has_photo: true,
      tool_count: 2,
      has_hoc: true,
      has_notes: false,
      ...DEVICE,
      $lib: 'klippa-app',
      $geoip_disable: true,
      $process_person_profile: false,
    });
  });

  it('always turns GeoIP off and never asks for a person profile', async () => {
    const service = makeService();
    service.track(opened);
    await service.captureException(new Error('x'), { fatal: false, mechanism: 'global_handler' });
    await service.flush();
    for (const event of sentBody().batch) {
      expect(event.properties.$geoip_disable).toBe(true);
      expect(event.properties.$process_person_profile).toBe(false);
      expect(event.properties).not.toHaveProperty('$set');
      expect(event.properties).not.toHaveProperty('$set_once');
      expect(event.event).not.toBe('$identify');
    }
  });

  it('uses the same random install id for every event and never anything else', async () => {
    const service = makeService();
    service.track(opened);
    service.track({ name: '$screen', properties: { $screen_name: 'Log' } });
    await settle();
    await service.flush();
    const ids = new Set(sentBody().batch.map((e) => e.distinct_id));
    expect(ids.size).toBe(1);
  });

  it('carries no property beyond the event allowlist and the fixed envelope', async () => {
    const service = makeService();
    service.track({
      name: 'mow_saved',
      properties: {
        job: 'mow',
        has_photo: false,
        tool_count: 1,
        has_hoc: false,
        has_notes: true,
        // Smuggled past the types on purpose.
        notes: 'reel low at 0.5',
        lat: 32.7767,
      },
    } as never);
    await settle();
    await service.flush();
    const props = sentBody().batch[0].properties;
    const allowed = [...ENVELOPE_KEYS, 'job', 'has_photo', 'tool_count', 'has_hoc', 'has_notes'];
    for (const key of Object.keys(props)) expect(allowed).toContain(key);
    expect(JSON.stringify(props)).not.toContain('reel low');
    expect(JSON.stringify(props)).not.toContain('32.7767');
  });

  it('drops an event the app does not define', async () => {
    const service = makeService();
    service.track({ name: 'note_typed', properties: { text: 'hi' } } as never);
    await settle();
    await service.flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends a crash report scrubbed of logged content', async () => {
    const service = makeService();
    const message = 'Could not save "my secret note" at 32.7767 to /docs/photos/a.jpg';
    const error = new Error(message);
    error.stack = `Error: ${message}\n    at save (/var/app/main.jsbundle:1:42)`;
    await service.captureException(error, { fatal: true, mechanism: 'global_handler' });
    await service.flush();

    const [event] = sentBody().batch;
    expect(event.event).toBe('$exception');
    expect(event.properties.$exception_level).toBe('fatal');
    const raw = fetchMock.mock.calls[0][1].body as string;
    expect(raw).not.toContain('secret note');
    expect(raw).not.toContain('Could not save');
    expect(raw).not.toContain('32.7767');
    expect(raw).not.toContain('a.jpg');
    expect(raw).not.toContain('/var/app');
    expect(raw).toContain('main.jsbundle');
  });

  it('records at most a fixed number of crash reports per launch', async () => {
    const service = makeService();
    for (let i = 0; i < MAX_EXCEPTIONS_PER_LAUNCH + 40; i += 1) {
      await service.captureException(new Error('tick'), {
        fatal: false,
        mechanism: 'global_handler',
      });
    }
    await settle();
    await service.flush();
    const sent = fetchMock.mock.calls.flatMap((_c, i) => sentBody(i).batch);
    expect(sent.filter((e) => e.event === '$exception')).toHaveLength(MAX_EXCEPTIONS_PER_LAUNCH);
  });

  it('still records a fatal crash after the cap is reached', async () => {
    const service = makeService();
    for (let i = 0; i < MAX_EXCEPTIONS_PER_LAUNCH + 5; i += 1) {
      await service.captureException(new Error('tick'), {
        fatal: false,
        mechanism: 'global_handler',
      });
    }
    await service.captureException(new Error('down'), { fatal: true, mechanism: 'global_handler' });
    await settle();
    await service.flush();
    const sent = fetchMock.mock.calls.flatMap((_c, i) => sentBody(i).batch);
    expect(sent.filter((e) => e.properties.$exception_level === 'fatal')).toHaveLength(1);
  });
});

describe('queueing', () => {
  it('persists an event in a versioned envelope before it is sent', async () => {
    const service = makeService();
    service.track(opened);
    await settle();
    const raw = JSON.parse((await AsyncStorage.getItem(QUEUE_KEY)) as string);
    expect(raw.v).toBe(CURRENT_QUEUE_VERSION);
    expect(raw.events).toHaveLength(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends on its own after the delay', async () => {
    const service = makeService();
    service.track(opened);
    await settle();
    jest.advanceTimersByTime(FLUSH_DELAY_MS);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await storedQueue()).toEqual([]);
  });

  it('sends at once when enough events are waiting', async () => {
    const service = makeService();
    for (let i = 0; i < FLUSH_AT; i += 1) service.track(opened);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sentBody().batch).toHaveLength(FLUSH_AT);
  });

  it('clears the stored queue after a successful send', async () => {
    const service = makeService();
    service.track(opened);
    await settle();
    await service.flush();
    expect(await AsyncStorage.getItem(QUEUE_KEY)).toBeNull();
  });

  it('does nothing when there is nothing to send', async () => {
    await makeService().flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends what a previous launch left behind, oldest first', async () => {
    const first = makeService();
    fetchMock.mockImplementation(() => Promise.reject(new Error('offline')));
    first.track(opened);
    await settle();
    await first.flush();
    expect(await storedQueue()).toHaveLength(1);

    fetchMock.mockImplementation(() => respond(200));
    const second = makeService();
    second.track({ name: '$screen', properties: { $screen_name: 'Home' } });
    await settle();
    await second.flush();
    expect(sentBody(1).batch.map((e) => e.event)).toEqual(['Application Opened', '$screen']);
  });

  it('keeps the same event uuid across a retry so a duplicate can be told apart', async () => {
    const service = makeService();
    fetchMock.mockImplementationOnce(() => respond(503));
    service.track(opened);
    await settle();
    await service.flush();
    await service.flush();
    expect(sentBody(1).batch[0].uuid).toBe(sentBody(0).batch[0].uuid);
  });

  it('drops the oldest events past the cap', async () => {
    fetchMock.mockImplementation(() => respond(503));
    const service = makeService();
    for (let i = 0; i < MAX_QUEUE + 5; i += 1) {
      service.track({ name: '$screen', properties: { $screen_name: `S${i}` } });
    }
    await settle();
    await settle();
    const stored = (await storedQueue()) as unknown as Array<{
      properties: { $screen_name: string };
    }>;
    expect(stored).toHaveLength(MAX_QUEUE);
    expect(stored[0].properties.$screen_name).toBe('S5');
  });

  it('sends at most one batch per request and schedules the rest', async () => {
    const stored = Array.from({ length: MAX_BATCH + 3 }, (_, i) => ({
      uuid: `u${i}`,
      event: 'Application Opened',
      timestamp: '2026-12-03T00:00:00.000Z',
      properties: { from_background: false },
    }));
    await AsyncStorage.setItem(
      QUEUE_KEY,
      JSON.stringify({ v: CURRENT_QUEUE_VERSION, events: stored }),
    );
    const service = makeService();
    await service.flush();
    expect(sentBody(0).batch).toHaveLength(MAX_BATCH);
    expect(await storedQueue()).toHaveLength(3);

    jest.advanceTimersByTime(FLUSH_DELAY_MS);
    await settle();
    expect(sentBody(1).batch).toHaveLength(3);
    expect(await storedQueue()).toEqual([]);
  });

  it('does not run two sends at once', async () => {
    let finish: (value: { ok: boolean; status: number }) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const service = makeService();
    service.track(opened);
    await settle();
    const a = service.flush();
    const b = service.flush();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    finish({ ok: true, status: 200 });
    await Promise.all([a, b]);
    expect(await storedQueue()).toEqual([]);
  });

  it('keeps an event queued while a send is in flight', async () => {
    let finish: (value: { ok: boolean; status: number }) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const service = makeService();
    service.track(opened);
    await settle();
    const sending = service.flush();
    await settle();
    // Queued (and durable) without waiting for the slow request.
    await service.captureException(new Error('boom'), { fatal: true, mechanism: 'global_handler' });
    expect((await storedQueue()).map((e) => e.event)).toEqual(['Application Opened', '$exception']);
    finish({ ok: true, status: 200 });
    await sending;
    expect((await storedQueue()).map((e) => e.event)).toEqual(['$exception']);
  });
});

describe('the usage data switch (D-107)', () => {
  const off = JSON.stringify({ v: 1, enabled: false });

  it('saved off: nothing is queued, sent, or reported, crashes included', async () => {
    await AsyncStorage.setItem(CONSENT_KEY, off);
    const service = makeService();
    service.track(opened);
    await service.captureException(new Error('boom'), { fatal: true, mechanism: 'global_handler' });
    await settle();
    await service.flush();
    jest.runOnlyPendingTimers();
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(QUEUE_KEY)).toBeNull();
  });

  it('saved off: a card_shared is not queued or sent either (D-123)', async () => {
    await AsyncStorage.setItem(CONSENT_KEY, off);
    const service = makeService();
    service.track({
      name: 'card_shared',
      properties: { format: 'story', kind: 'mow', photo: false },
    });
    await settle();
    await service.flush();
    jest.runOnlyPendingTimers();
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(QUEUE_KEY)).toBeNull();
  });

  it('saved off: first_run_finished and lawn_traced are not queued or sent (D-129)', async () => {
    await AsyncStorage.setItem(CONSENT_KEY, off);
    const service = makeService();
    service.track({
      name: 'first_run_finished',
      properties: {
        goal: 'weeds',
        zone_set: true,
        grass_set: false,
        traced: true,
        logged_past_mow: false,
      },
    });
    service.track({ name: 'lawn_traced', properties: { from: 'first_run' } });
    await settle();
    await service.flush();
    jest.runOnlyPendingTimers();
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(QUEUE_KEY)).toBeNull();
  });

  it('an unreadable or malformed switch fails closed', async () => {
    await AsyncStorage.setItem(CONSENT_KEY, '{"v":1,"enabled":"yes"}');
    const service = makeService();
    service.track(opened);
    await settle();
    await service.flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('turning it off deletes the queue unsent and the install ID, and sends nothing after', async () => {
    fetchMock.mockImplementation(() => respond(503));
    const service = makeService();
    service.track(opened);
    await settle();
    await service.flush(); // fails, the event stays queued
    expect(await AsyncStorage.getItem(QUEUE_KEY)).not.toBeNull();
    const firstId = await getInstallId();
    expect(await AsyncStorage.getItem(INSTALL_ID_KEY)).not.toBeNull();

    await service.setConsent(false);
    expect(await AsyncStorage.getItem(QUEUE_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(INSTALL_ID_KEY)).toBeNull();

    fetchMock.mockClear();
    fetchMock.mockImplementation(() => respond(200));
    service.track(opened);
    jest.runOnlyPendingTimers();
    await settle();
    await service.flush();
    expect(fetchMock).not.toHaveBeenCalled();

    // Back on: queues from the next event, under a new install ID.
    await service.setConsent(true);
    service.track(opened);
    await settle();
    await service.flush();
    expect(sentBody().batch).toHaveLength(1);
    expect(sentBody().batch[0].distinct_id).not.toBe(firstId);
  });

  it('a send in flight when it is turned off may land, but leaves nothing queued or scheduled', async () => {
    let answer!: (r: { ok: boolean; status: number }) => void;
    fetchMock.mockImplementation(() => new Promise((r) => (answer = r)));
    const service = makeService();
    service.track(opened);
    await settle();
    const sending = service.flush();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await service.setConsent(false);
    answer({ ok: false, status: 503 });
    await sending;
    await settle();
    expect(await AsyncStorage.getItem(QUEUE_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(INSTALL_ID_KEY)).toBeNull();
    jest.runOnlyPendingTimers();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('turning it on sends no event about the change', async () => {
    const service = makeService();
    await service.setConsent(false);
    await service.setConsent(true);
    await settle();
    await service.flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('failures', () => {
  it.each([500, 503, 408, 429])('keeps the batch for a retry on %i', async (status) => {
    fetchMock.mockImplementation(() => respond(status));
    const service = makeService();
    service.track(opened);
    await settle();
    await service.flush();
    expect(await storedQueue()).toHaveLength(1);
  });

  it.each([400, 401, 413])('drops a batch the server will never accept (%i)', async (status) => {
    fetchMock.mockImplementation(() => respond(status));
    const service = makeService();
    service.track(opened);
    await settle();
    await service.flush();
    expect(await storedQueue()).toEqual([]);
  });

  it('keeps the batch when the network rejects, and never throws', async () => {
    fetchMock.mockImplementation(() => Promise.reject(new Error('offline')));
    const service = makeService();
    service.track(opened);
    await settle();
    await expect(service.flush()).resolves.toBeUndefined();
    expect(await storedQueue()).toHaveLength(1);
  });

  it('retries a failed send on its own, with a growing delay', async () => {
    fetchMock.mockImplementation(() => Promise.reject(new Error('offline')));
    const service = makeService();
    service.track(opened);
    await settle();
    await service.flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(RETRY_BASE_MS - 1);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Second failure: the wait doubles.
    jest.advanceTimersByTime(RETRY_BASE_MS);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    jest.advanceTimersByTime(RETRY_BASE_MS);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(3);

    fetchMock.mockImplementation(() => respond(200));
    jest.advanceTimersByTime(RETRY_MAX_MS);
    await settle();
    expect(await storedQueue()).toEqual([]);
  });

  it('does not fire a request per event while sends are failing', async () => {
    fetchMock.mockImplementation(() => Promise.reject(new Error('offline')));
    const service = makeService();
    for (let i = 0; i < 30; i += 1) service.track(opened);
    await settle();
    // One threshold send (which failed); the rest wait for the retry timer.
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(2);
    expect(await storedQueue()).toHaveLength(30);
  });

  it('aborts a request that hangs past the timeout and keeps the batch', async () => {
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const service = makeService();
    service.track(opened);
    await settle();
    const flushing = service.flush();
    await settle();
    jest.advanceTimersByTime(REQUEST_TIMEOUT_MS);
    await flushing;
    expect(await storedQueue()).toHaveLength(1);
  });

  it.each([
    ['unparseable', '{nope'],
    ['a bare array', JSON.stringify([{ event: 'x' }])],
    ['a wrong version', JSON.stringify({ v: 99, events: [] })],
    ['null', 'null'],
  ])('starts empty when the stored queue is %s', async (_label, raw) => {
    await AsyncStorage.setItem(QUEUE_KEY, raw);
    const service = makeService();
    service.track(opened);
    await settle();
    await service.flush();
    expect(sentBody().batch.map((e) => e.event)).toEqual(['Application Opened']);
  });

  it('drops malformed stored elements and keeps the good ones', async () => {
    const good = {
      uuid: 'u1',
      event: 'Application Opened',
      timestamp: '2026-12-03T00:00:00.000Z',
      properties: { from_background: true },
    };
    await AsyncStorage.setItem(
      QUEUE_KEY,
      JSON.stringify({
        v: CURRENT_QUEUE_VERSION,
        events: [null, 'x', { event: 'no-uuid' }, { ...good, properties: [] }, good],
      }),
    );
    const service = makeService();
    await service.flush();
    expect(sentBody().batch.map((e) => e.uuid)).toEqual(['u1']);
    expect(console.warn).toHaveBeenCalled();
  });

  it('still sends from memory when storage reads and writes fail', async () => {
    // The switch itself reads fine (an unreadable switch fails closed, below).
    jest
      .spyOn(AsyncStorage, 'getItem')
      .mockImplementation((key: string) =>
        key === CONSENT_KEY ? Promise.resolve(null) : Promise.reject(new Error('disk')),
      );
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValue(new Error('disk'));
    jest.spyOn(AsyncStorage, 'removeItem').mockRejectedValue(new Error('disk'));
    const service = makeService();
    service.track(opened);
    await settle();
    await service.flush();
    expect(sentBody().batch).toHaveLength(1);
  });

  it('survives a value that cannot be turned into a report', async () => {
    const hostile = {
      get message(): string {
        throw new Error('getter');
      },
    };
    const service = makeService();
    await expect(
      service.captureException(hostile, { fatal: false, mechanism: 'unhandled_rejection' }),
    ).resolves.toBeUndefined();
  });
});
