import type { Mow } from '../mow/models';
import type { MowRepository } from '../mow/repositories';
import type { Activity, ActivityService } from './ActivityService';
import {
  BACKFILL_LOOKBACK_MS,
  BACKFILL_SETTLE_MS,
  BACKFILL_MAX_MOWS,
  BACKFILL_MIN_INTERVAL_MS,
  backfillCandidates,
  backfillMissingActivity,
  createBackfillRunner,
} from './backfillActivity';

const NOW = new Date(2026, 11, 12, 18, 0).getTime();
const HOUR = 60 * 60 * 1000;
const ACTIVITY: Activity = {
  steps: 5120,
  distanceMi: 2.31,
  source: 'Apple Watch',
  capturedAt: '2026-12-12T23:00:00.000Z',
};

function mow(id: string, endedHoursAgo: number, overrides: Partial<Mow> = {}): Mow {
  const endedAt = NOW - endedHoursAgo * HOUR;
  return {
    id,
    propertyId: 'prop-1',
    startedAt: endedAt - 40 * 60 * 1000,
    endedAt,
    durationSeconds: 2400,
    ...overrides,
  };
}

function fakes(mows: Mow[], read: ActivityService['getActivityForWindow']) {
  const attached: string[] = [];
  const repository = {
    listMows: jest.fn(async () => mows),
    attachActivityIfMissing: jest.fn(async (id: string) => {
      attached.push(id);
      return true;
    }),
  } as unknown as MowRepository;
  const service: ActivityService = { getActivityForWindow: jest.fn(read) };
  return { repository, service, attached };
}

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('backfillCandidates', () => {
  it('keeps recent mows with no activity, newest first', () => {
    const list = [mow('a', 30), mow('b', 2), mow('c', 100)];
    expect(backfillCandidates(list, NOW).map((m) => m.id)).toEqual(['b', 'a', 'c']);
  });

  it('skips mows with activity, too old, too recent, in the future, or too short', () => {
    const list = [
      mow('has', 1, { activity: ACTIVITY }),
      mow('fresh', 0.25),
      mow('old', BACKFILL_LOOKBACK_MS / HOUR + 1),
      mow('future', -1),
      mow('short', 1, { startedAt: NOW - HOUR - 30 * 1000 }),
      mow('broken', 1, { endedAt: Number.NaN }),
      mow('ok', 1),
    ];
    expect(backfillCandidates(list, NOW).map((m) => m.id)).toEqual(['ok']);
  });

  it('keeps mows right at the settle and lookback edges', () => {
    const edges = [mow('old', BACKFILL_LOOKBACK_MS / HOUR), mow('new', BACKFILL_SETTLE_MS / HOUR)];
    expect(backfillCandidates(edges, NOW).map((m) => m.id)).toEqual(['new', 'old']);
  });

  it('takes at most BACKFILL_MAX_MOWS', () => {
    const list = Array.from({ length: BACKFILL_MAX_MOWS + 5 }, (_, i) => mow(`m${i}`, i + 1));
    const picked = backfillCandidates(list, NOW);
    expect(picked).toHaveLength(BACKFILL_MAX_MOWS);
    expect(picked[0].id).toBe('m0');
  });
});

describe('backfillMissingActivity', () => {
  it('reads each candidate without asking for permission and attaches what it finds', async () => {
    const list = [mow('a', 1), mow('b', 5), mow('done', 2, { activity: ACTIVITY })];
    const { repository, service, attached } = fakes(list, async (start) =>
      start === list[0].startedAt ? ACTIVITY : null,
    );
    await expect(backfillMissingActivity({ repository, service }, NOW)).resolves.toBe(1);
    expect(attached).toEqual(['a']);
    expect(service.getActivityForWindow).toHaveBeenCalledTimes(2);
    expect(service.getActivityForWindow).toHaveBeenCalledWith(
      list[0].startedAt,
      list[0].endedAt,
      { askPermission: false },
    );
  });

  it('does not count a mow that got activity from elsewhere first', async () => {
    const { repository, service } = fakes([mow('a', 1)], async () => ACTIVITY);
    (repository.attachActivityIfMissing as jest.Mock).mockResolvedValue(false);
    await expect(backfillMissingActivity({ repository, service }, NOW)).resolves.toBe(0);
  });

  it('skips one failing mow and keeps going', async () => {
    const list = [mow('bad', 1), mow('good', 2)];
    const { repository, service, attached } = fakes(list, async (start) => {
      if (start === list[0].startedAt) throw new Error('boom');
      return ACTIVITY;
    });
    await expect(backfillMissingActivity({ repository, service }, NOW)).resolves.toBe(1);
    expect(attached).toEqual(['good']);
  });

  it('never rejects when the log cannot be read', async () => {
    const { repository, service } = fakes([], async () => ACTIVITY);
    (repository.listMows as jest.Mock).mockRejectedValue(new Error('storage'));
    await expect(backfillMissingActivity({ repository, service }, NOW)).resolves.toBe(0);
    expect(service.getActivityForWindow).not.toHaveBeenCalled();
  });
});

describe('createBackfillRunner', () => {
  it('runs at most once per interval and never twice at the same time', async () => {
    let now = NOW;
    const { repository, service } = fakes([mow('a', 1)], async () => ACTIVITY);
    let releaseList: () => void = () => {};
    (repository.listMows as jest.Mock).mockImplementation(
      () =>
        new Promise<Mow[]>((resolve) => {
          releaseList = () => resolve([mow('a', 1)]);
        }),
    );
    const run = createBackfillRunner({ repository, service }, () => now);

    const first = run();
    await expect(run()).resolves.toBe(0); // still running
    releaseList();
    await expect(first).resolves.toBe(1);

    now += BACKFILL_MIN_INTERVAL_MS - 1;
    await expect(run()).resolves.toBe(0); // too soon
    expect(repository.listMows).toHaveBeenCalledTimes(1);

    now += 1;
    const third = run();
    releaseList();
    await expect(third).resolves.toBe(1);
    expect(repository.listMows).toHaveBeenCalledTimes(2);
  });
});
