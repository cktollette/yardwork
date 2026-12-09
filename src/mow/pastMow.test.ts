import {
  buildManualDraft,
  fieldsFromDraft,
  MAX_MANUAL_MINUTES,
  newPastMowDraft,
  shouldCaptureWeather,
} from './pastMow';

// Local-time fixtures: the fields are local, like the pickers.
const NOW = new Date(2026, 11, 9, 13, 41, 30).getTime(); // Wed Dec 9, 1:41:30 pm
const MIN = 60_000;

describe('newPastMowDraft', () => {
  it('starts an hour ago on a five-minute mark, with no duration', () => {
    const d = newPastMowDraft(NOW);
    expect(d.startedAt).toBe(new Date(2026, 11, 9, 12, 40).getTime());
    expect(d.durationSeconds).toBe(0);
    expect(d.endedAt).toBe(d.startedAt);
  });
});

describe('fieldsFromDraft', () => {
  it('fills the date, the start time, and whole minutes', () => {
    const startedAt = new Date(2026, 10, 28, 9, 5).getTime();
    expect(fieldsFromDraft({ startedAt, endedAt: startedAt, durationSeconds: 42 * 60 + 20 })).toEqual({
      dateField: '2026-11-28',
      timeField: '09:05',
      minutesField: '42',
    });
  });

  it('leaves the minutes empty with no duration (new entry, or a recovered mow with none)', () => {
    expect(fieldsFromDraft(newPastMowDraft(NOW)).minutesField).toBe('');
    // Under half a minute rounds to 0: empty too, so it must be typed.
    expect(fieldsFromDraft({ startedAt: NOW, endedAt: NOW, durationSeconds: 20 }).minutesField).toBe('');
  });
});

describe('buildManualDraft', () => {
  const fields = { dateField: '2026-12-05', timeField: '09:30', minutesField: '45' };

  it('builds an unpaused session that ends the typed minutes after it starts', () => {
    const start = new Date(2026, 11, 5, 9, 30).getTime();
    expect(buildManualDraft(fields, NOW)).toEqual({
      ok: true,
      draft: { startedAt: start, endedAt: start + 45 * MIN, durationSeconds: 2700 },
    });
  });

  it('trims the fields', () => {
    const r = buildManualDraft({ dateField: ' 2026-12-05 ', timeField: '09:30 ', minutesField: ' 45 ' }, NOW);
    expect(r.ok).toBe(true);
  });

  it.each([[''], ['0'], ['-5'], ['4.5'], ['abc'], [String(MAX_MANUAL_MINUTES + 1)]])(
    'refuses %p minutes',
    (minutesField) => {
      expect(buildManualDraft({ ...fields, minutesField }, NOW)).toEqual({
        ok: false,
        title: 'Check the duration',
        message: 'Enter the minutes it took, from 1 to 1440.',
      });
    },
  );

  it('accepts 1 minute and a full day', () => {
    expect(buildManualDraft({ ...fields, minutesField: '1' }, NOW).ok).toBe(true);
    expect(
      buildManualDraft({ dateField: '2026-12-01', timeField: '00:00', minutesField: '1440' }, NOW).ok,
    ).toBe(true);
  });

  it('refuses a date that does not parse', () => {
    expect(buildManualDraft({ ...fields, dateField: '2026-02-30' }, NOW)).toMatchObject({
      ok: false,
      title: 'Check the date',
    });
  });

  it('refuses a session that ends after now, with a minute of slack', () => {
    // Started 30 minutes ago, typed 45: ends 15 minutes from now.
    expect(
      buildManualDraft({ dateField: '2026-12-09', timeField: '13:11', minutesField: '45' }, NOW),
    ).toEqual({
      ok: false,
      title: 'Check the time',
      message: 'A past session has to end before now. Move the start time or the date back.',
    });
    // Ends 30 seconds from now (the clock moved while the form was open): fine.
    expect(
      buildManualDraft({ dateField: '2026-12-09', timeField: '13:12', minutesField: '30' }, NOW).ok,
    ).toBe(true);
    // A start in the future fails even with one minute.
    expect(
      buildManualDraft({ dateField: '2026-12-10', timeField: '08:00', minutesField: '1' }, NOW).ok,
    ).toBe(false);
  });

  it('copy is ASCII', () => {
    for (const r of [
      buildManualDraft({ ...fields, minutesField: '' }, NOW),
      buildManualDraft({ ...fields, dateField: 'x' }, NOW),
      buildManualDraft({ ...fields, dateField: '2027-01-01' }, NOW),
    ]) {
      if (r.ok) throw new Error('expected a refusal');
      expect(`${r.title}${r.message}`).toMatch(/^[\x20-\x7E]*$/);
    }
  });
});

describe('shouldCaptureWeather', () => {
  const WINDOW = 30 * MIN;
  it('a timer session always tries', () => {
    expect(shouldCaptureWeather(false, NOW - 5 * 60 * MIN, NOW, WINDOW)).toBe(true);
  });
  it('a hand-logged session only when it ended inside the window', () => {
    expect(shouldCaptureWeather(true, NOW - 10 * MIN, NOW, WINDOW)).toBe(true);
    expect(shouldCaptureWeather(true, NOW - WINDOW, NOW, WINDOW)).toBe(true);
    expect(shouldCaptureWeather(true, NOW - WINDOW - 1, NOW, WINDOW)).toBe(false);
    expect(shouldCaptureWeather(true, NOW - 3 * 24 * 60 * MIN, NOW, WINDOW)).toBe(false);
  });
});
