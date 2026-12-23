import type { ReminderService } from './ReminderService';
import { reminderContent, syncReminder } from './syncReminder';

const local = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
const NOW = local(2027, 1, 15);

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

describe('syncReminder', () => {
  it('schedules the open date at 9 AM with the zone in the body', async () => {
    const s = service();
    await expect(syncReminder(s, '8a', [], NOW)).resolves.toBe(local(2027, 3, 1, 9));
    expect(s.schedule).toHaveBeenCalledWith(local(2027, 3, 1, 9), {
      title: 'Pre-emergent window is open',
      body: 'Zone 8a soil usually nears 55F in the next few weeks. Get it down before crabgrass sprouts.',
    });
    expect(s.requestPermission).not.toHaveBeenCalled();
  });

  it('a zone change reschedules', async () => {
    const s = service();
    await syncReminder(s, '6a', [], NOW);
    expect(s.schedule).toHaveBeenLastCalledWith(local(2027, 4, 1, 9), reminderContent('6a'));
  });

  it('an opener this year moves it to next year', async () => {
    const s = service();
    const opener = { id: 'p', startedAt: local(2027, 1, 10), job: 'pre_emergent' as const };
    await syncReminder(s, '8a', [opener], NOW);
    expect(s.schedule).toHaveBeenCalledWith(local(2028, 3, 1, 9), expect.anything());
  });

  it('no zone, a zone with no window, or no permission cancels', async () => {
    for (const [zone, perm] of [
      [undefined, 'granted'],
      ['11b', 'granted'],
      ['8a', 'denied'],
      ['8a', 'undetermined'],
    ] as const) {
      const s = service(perm);
      await expect(syncReminder(s, zone, [], NOW)).resolves.toBeNull();
      expect(s.cancel).toHaveBeenCalled();
      expect(s.schedule).not.toHaveBeenCalled();
    }
  });

  it('a failure resolves to null and never throws', async () => {
    const s = service();
    s.schedule.mockRejectedValue(new Error('boom'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(syncReminder(s, '8a', [], NOW)).resolves.toBeNull();
    warn.mockRestore();
  });

  it('copy is ASCII', () => {
    const c = reminderContent('8a');
    expect(`${c.title}${c.body}`).toMatch(/^[\x00-\x7F]*$/);
  });
});
