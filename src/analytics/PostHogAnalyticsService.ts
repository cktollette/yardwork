import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  AnalyticsEvent,
  AnalyticsService,
  ExceptionContext,
} from './AnalyticsService';
import { deviceProperties, type DeviceProperties } from './device';
import { sanitize } from './events';
import { buildExceptionProperties } from './exception';
import { readConsent } from './consent';
import { deleteInstallId, getInstallId, randomUuid } from './installId';

/**
 * PostHog-backed AnalyticsService: a small first-party client for PostHog's
 * public capture endpoint (D-097). The ONLY place `fetch` and PostHog's request
 * shape appear.
 *
 * Why not the PostHog SDK: everything this client sends is assembled here from
 * an explicit allowlist, so the binary can be checked line by line against the
 * privacy policy. There is no autocapture, no session replay, no feature-flag
 * or remote-config request, no `identify`, and nothing a project setting can
 * switch on from the server.
 *
 * What every event carries, and nothing else:
 * - the event name and its sanitized properties (events.ts) or a scrubbed
 *   crash report (exception.ts),
 * - the device details in device.ts,
 * - the random per-install ID (installId.ts) as `distinct_id`,
 * - `$geoip_disable: true`, so no location is derived from the IP address,
 * - `$process_person_profile: false`, so no person profile is created.
 *
 * Events are queued on disk (a `{ v, events }` envelope) and sent in batches:
 * shortly after they happen, when the app goes to the background, and on the
 * next launch for anything that did not make it. A failed send is retried with
 * a growing delay. Nothing here throws.
 *
 * Failures are quiet for the user by design, and the dev-log below prints only
 * in a development build, where analytics is off: in a release build a failure
 * here leaves no trace on the device. The signal is on the receiving side
 * (events stop arriving in PostHog), which `docs/now.md` tells sessions to check.
 */
export const QUEUE_KEY = '@yardwork/analytics/queue';
export const CURRENT_QUEUE_VERSION = 1;

/** Oldest events are dropped past this, so an offline phone cannot grow the queue forever. */
export const MAX_QUEUE = 200;
/** Events per request. */
export const MAX_BATCH = 50;
/** Send as soon as this many are waiting. */
export const FLUSH_AT = 10;
/** Otherwise send this long after the first waiting event. */
export const FLUSH_DELAY_MS = 10_000;
/** After a failed send, wait this long before the next automatic try, doubling up to the cap. */
export const RETRY_BASE_MS = 30_000;
export const RETRY_MAX_MS = 10 * 60_000;
/**
 * Non-fatal crash reports recorded per launch. A repeating error (a throwing timer
 * tick) would otherwise flood the queue, the radio, and the PostHog quota.
 */
export const MAX_EXCEPTIONS_PER_LAUNCH = 10;
/** Abort a request that has not answered within this budget. */
export const REQUEST_TIMEOUT_MS = 10_000;

const LIB_NAME = 'klippa-app';

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

interface QueuedEvent {
  uuid: string;
  event: string;
  /** ISO-8601 time the event happened (not when it was sent). */
  timestamp: string;
  properties: { [key: string]: Json };
}

export interface PostHogAnalyticsConfig {
  enabled: boolean;
  host: string;
  token: string;
  /** Injected for tests; defaults to the real device details. */
  device?: () => DeviceProperties;
  /** Injected for tests; defaults to the saved usage data switch. */
  consent?: () => Promise<boolean>;
}

function devLog(message: string): void {
  if (__DEV__) console.warn(`[analytics] ${message}`);
}

function isQueuedEvent(value: unknown): value is QueuedEvent {
  if (typeof value !== 'object' || value === null) return false;
  const e = value as Partial<Record<keyof QueuedEvent, unknown>>;
  return (
    typeof e.uuid === 'string' &&
    typeof e.event === 'string' &&
    typeof e.timestamp === 'string' &&
    typeof e.properties === 'object' &&
    e.properties !== null &&
    !Array.isArray(e.properties)
  );
}

export class PostHogAnalyticsService implements AnalyticsService {
  private queue: QueuedEvent[] = [];
  private loaded = false;
  /**
   * Serializes every queue mutation and its write to disk through one promise
   * chain, so a read-modify-write never clobbers another. The network request
   * itself runs OFF the chain: a slow send must not hold up queueing a crash.
   */
  private chain: Promise<unknown> = Promise.resolve();
  private sending: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Consecutive failed sends; drives the retry delay. Zero when healthy. */
  private failures = 0;
  private exceptionsThisLaunch = 0;
  /** The usage data switch: null until the saved value is read. */
  private consented: boolean | null = null;
  private consentRead: Promise<void> | null = null;

  constructor(private readonly config: PostHogAnalyticsConfig) {}

  /** Whether the switch allows queueing and sending. Reads the saved value once. */
  private async allowed(): Promise<boolean> {
    if (this.consented === null) {
      if (!this.consentRead) {
        this.consentRead = (this.config.consent ?? readConsent)()
          .catch(() => false)
          .then((on) => {
            // A switch flipped while the read was pending wins.
            if (this.consented === null) this.consented = on;
          });
      }
      await this.consentRead;
      // Saved off: make sure nothing from before is left (runs in the chain).
      if (this.consented === false) await this.wipe();
    }
    return this.consented === true;
  }

  async setConsent(enabled: boolean): Promise<void> {
    this.consented = enabled;
    if (enabled || !this.config.enabled) return;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    // Delete what is queued, unsent, after any write already in the chain.
    await this.serialize(() => this.wipe());
  }

  /**
   * The switch is off: drop the queue in memory and on disk, and the install
   * ID. Runs inside the chain. Repeated on every launch that reads off, so a
   * delete that failed once is retried.
   */
  private async wipe(): Promise<void> {
    this.loaded = true;
    this.queue = [];
    try {
      await AsyncStorage.removeItem(QUEUE_KEY);
    } catch (e) {
      devLog(`queue delete failed, will retry next launch: ${String(e)}`);
    }
    await deleteInstallId();
  }

  track(event: AnalyticsEvent): void {
    if (!this.config.enabled || this.consented === false) return;
    try {
      const properties = sanitize(event);
      if (properties === null) {
        devLog(`dropped unknown event: ${String((event as { name?: unknown }).name)}`);
        return;
      }
      void this.enqueue(event.name, properties);
    } catch (e) {
      // A caller's work (a save, a navigation) must never fail because of this.
      devLog(`could not record event: ${String(e)}`);
    }
  }

  captureException(error: unknown, context: ExceptionContext): Promise<void> {
    if (!this.config.enabled || this.consented === false) return Promise.resolve();
    // The cap is for repeating non-fatal errors. A fatal is the last report of
    // the launch and is always recorded.
    if (!context.fatal) {
      if (this.exceptionsThisLaunch >= MAX_EXCEPTIONS_PER_LAUNCH) return Promise.resolve();
      this.exceptionsThisLaunch += 1;
    }
    let properties: { [key: string]: Json };
    try {
      properties = buildExceptionProperties(error, context) as unknown as { [key: string]: Json };
    } catch (e) {
      devLog(`could not build crash report: ${String(e)}`);
      return Promise.resolve();
    }
    return this.enqueue('$exception', properties);
  }

  flush(): Promise<void> {
    if (!this.config.enabled || this.consented === false) return Promise.resolve();
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.sending) {
      this.sending = this.send().finally(() => {
        this.sending = null;
      });
    }
    return this.sending;
  }

  /** Run `task` after every earlier queue mutation. Never rejects. */
  private serialize<T>(task: () => Promise<T>): Promise<T | undefined> {
    const run = this.chain.then(task).catch((e) => {
      devLog(`queue operation failed: ${String(e)}`);
      return undefined;
    });
    this.chain = run;
    return run;
  }

  private async enqueue(event: string, properties: { [key: string]: Json }): Promise<void> {
    const queued: QueuedEvent = {
      uuid: randomUuid(),
      event,
      timestamp: new Date().toISOString(),
      properties,
    };
    const size = await this.serialize(async () => {
      if (!(await this.allowed())) return null;
      await this.load();
      this.queue.push(queued);
      if (this.queue.length > MAX_QUEUE) {
        devLog(`queue full, dropping ${this.queue.length - MAX_QUEUE} oldest`);
        this.queue = this.queue.slice(this.queue.length - MAX_QUEUE);
      }
      await this.persist();
      return this.queue.length;
    });
    if (size === null) return; // the usage data switch is off: nothing queued
    // While sends are failing, wait for the retry timer instead of firing a
    // request per event.
    if (size !== undefined && size >= FLUSH_AT && this.failures === 0) void this.flush();
    else this.scheduleFlush();
  }

  private scheduleFlush(): void {
    if (this.timer || this.consented === false) return;
    const delay =
      this.failures === 0
        ? FLUSH_DELAY_MS
        : Math.min(RETRY_BASE_MS * 2 ** (this.failures - 1), RETRY_MAX_MS);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, delay);
  }

  /** Read the persisted queue once per launch. Malformed elements are dropped and dev-logged. */
  private async load(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    let raw: string | null;
    try {
      raw = await AsyncStorage.getItem(QUEUE_KEY);
    } catch (e) {
      devLog(`queue read failed: ${String(e)}`);
      return;
    }
    if (raw == null) return;
    try {
      const parsed: unknown = JSON.parse(raw);
      const envelope = parsed as { v?: unknown; events?: unknown } | null;
      if (
        typeof envelope !== 'object' ||
        envelope === null ||
        envelope.v !== CURRENT_QUEUE_VERSION ||
        !Array.isArray(envelope.events)
      ) {
        devLog('stored queue was not a current envelope, starting empty');
        return;
      }
      const events = envelope.events.filter(isQueuedEvent);
      if (events.length !== envelope.events.length) {
        devLog(`dropped ${envelope.events.length - events.length} malformed queued events`);
      }
      // Anything stored came before what was queued while the read was pending.
      this.queue = [...events, ...this.queue].slice(-MAX_QUEUE);
    } catch {
      devLog('stored queue was unparseable, starting empty');
    }
  }

  private async persist(): Promise<void> {
    try {
      if (this.queue.length === 0) await AsyncStorage.removeItem(QUEUE_KEY);
      else {
        await AsyncStorage.setItem(
          QUEUE_KEY,
          JSON.stringify({ v: CURRENT_QUEUE_VERSION, events: this.queue }),
        );
      }
    } catch (e) {
      // The events stay in memory for this launch; they are lost only if the
      // app dies before they are sent.
      devLog(`queue write failed: ${String(e)}`);
    }
  }

  private async send(): Promise<void> {
    const batch = await this.serialize(async () => {
      if (!(await this.allowed())) return [];
      await this.load();
      return this.queue.slice(0, MAX_BATCH);
    });
    if (!batch || batch.length === 0) return;

    let done: boolean;
    try {
      const installId = await getInstallId();
      // Switched off since the batch was read: only a request already sent may land.
      if (this.consented !== true) return;
      done = await this.post(batch, installId);
    } catch (e) {
      devLog(`send failed, will retry: ${String(e)}`);
      done = false;
    }
    if (!done) {
      this.failures += 1;
      this.scheduleFlush();
      return;
    }
    this.failures = 0;

    const sent = new Set(batch.map((e) => e.uuid));
    const remaining = await this.serialize(async () => {
      this.queue = this.queue.filter((e) => !sent.has(e.uuid));
      await this.persist();
      return this.queue.length;
    });
    if (remaining) this.scheduleFlush();
  }

  /**
   * POST one batch. Returns true when the batch is finished with: accepted, or
   * rejected in a way a retry cannot fix (a 4xx other than 408 and 429), in
   * which case it is dropped so one bad batch cannot block the queue forever.
   * Returns false to keep it for a later retry.
   */
  private async post(batch: QueuedEvent[], installId: string): Promise<boolean> {
    const device = (this.config.device ?? deviceProperties)();
    const body = {
      api_key: this.config.token,
      batch: batch.map((e) => ({
        uuid: e.uuid,
        event: e.event,
        distinct_id: installId,
        timestamp: e.timestamp,
        properties: {
          ...e.properties,
          ...device,
          $lib: LIB_NAME,
          $geoip_disable: true,
          $process_person_profile: false,
        },
      })),
    };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(`${this.config.host}/batch/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (res.ok) return true;
      const retryable = res.status >= 500 || res.status === 408 || res.status === 429;
      devLog(`send got ${res.status}, ${retryable ? 'will retry' : 'dropping the batch'}`);
      return !retryable;
    } finally {
      clearTimeout(timeout);
    }
  }
}
