import type { ReminderService } from '../reminder/ReminderService';
import { reportContent, reportFireAt, syncReport } from './syncReport';

const NOW = new Date(2026, 10, 18, 12).getTime(); // Nov 18, 2026, local

function service(permission: 'granted' | 'denied' | 'undetermined' = 'granted') {
  return {
    getPermission: jest.fn().mockResolvedValue(permission),
    requestPermission: jest.fn(),
    schedule: jest.fn().mockResolvedValue(undefined),
    cancel: jest.fn().mockResolvedValue(undefined),
    scheduleReport: jest.fn().mockResolvedValue(undefined),
    cancelReport: jest.fn().mockResolvedValue(undefined),
    onTap: jest.fn(),
  } satisfies ReminderService;
}

const mow = (day: number, extra: object = {}) => ({
  id: `m${day}`,
  startedAt: new Date(2026, 10, day, 9).getTime(),
  durationSeconds: 1800,
  ...extra,
});

describe('syncReport', () => {
  it('schedules 9 AM on the 1st of next month once this month has its second mow', async () => {
    const s = service();
    const at = new Date(2026, 11, 1, 9).getTime();
    expect(reportFireAt(NOW)).toBe(at);
    await expect(syncReport(s, [mow(3), mow(10)], NOW)).resolves.toBe(at);
    expect(s.scheduleReport).toHaveBeenCalledWith(at, reportContent('November'));
    expect(s.cancelReport).not.toHaveBeenCalled();
  });

  it('cancels with one mow (a delete under 2), leaf cleanups and pre-emergents not counted', async () => {
    const s = service();
    await expect(
      syncReport(
        s,
        [mow(3), mow(5, { job: 'leaf_cleanup' }), mow(7, { job: 'pre_emergent' })],
        NOW,
      ),
    ).resolves.toBeNull();
    expect(s.cancelReport).toHaveBeenCalled();
    expect(s.scheduleReport).not.toHaveBeenCalled();
  });

  it('cancels without permission and never prompts', async () => {
    for (const p of ['denied', 'undetermined'] as const) {
      const s = service(p);
      await expect(syncReport(s, [mow(3), mow(10)], NOW)).resolves.toBeNull();
      expect(s.cancelReport).toHaveBeenCalled();
      expect(s.requestPermission).not.toHaveBeenCalled();
    }
  });

  it('on the 1st before 9 AM it keeps last month\'s notification for today', async () => {
    const s = service();
    const early = new Date(2026, 11, 1, 7).getTime();
    await expect(syncReport(s, [mow(3), mow(10)], early)).resolves.toBe(new Date(2026, 11, 1, 9).getTime());
    expect(s.scheduleReport).toHaveBeenCalledWith(new Date(2026, 11, 1, 9).getTime(), reportContent('November'));
    // After 9 AM the new month rules: no December mows, so it cancels.
    const s2 = service();
    await syncReport(s2, [mow(3), mow(10)], new Date(2026, 11, 1, 10).getTime());
    expect(s2.cancelReport).toHaveBeenCalled();
  });

  it('December schedules for January 1 of next year; failures never throw', async () => {
    expect(reportFireAt(new Date(2026, 11, 20).getTime())).toBe(new Date(2027, 0, 1, 9).getTime());
    const s = service();
    s.scheduleReport.mockRejectedValue(new Error('boom'));
    await expect(syncReport(s, [mow(3), mow(10)], NOW)).resolves.toBeNull();
  });

  it('the copy names the month and carries no numbers', () => {
    const c = reportContent('November');
    expect(c.title).toBe('Your November yard report');
    expect(c.body).toBe('See how November stacked up: mows, gaps, and height of cut.');
    expect(`${c.title}${c.body}`).not.toMatch(/\d/);
  });
});
