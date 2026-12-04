import {
  formatClockTime,
  formatCompact,
  formatDuration,
  formatMonthHeading,
  formatMowDate,
  formatMowDay,
  formatMowDayHeading,
  formatTemp,
  formatThousands,
  formatWeekday,
} from './format';

describe('formatDuration', () => {
  it('reads MM:SS zero-padded under one hour', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(5)).toBe('00:05');
    expect(formatDuration(2538)).toBe('42:18');
    expect(formatDuration(2400)).toBe('40:00');
    expect(formatDuration(3599)).toBe('59:59');
  });

  it('reads H:MM:SS from one hour', () => {
    expect(formatDuration(3600)).toBe('1:00:00');
    expect(formatDuration(3738)).toBe('1:02:18');
    expect(formatDuration(3661)).toBe('1:01:01');
    expect(formatDuration(36_000)).toBe('10:00:00');
  });

  it('clamps negatives, floors fractions, and tolerates non-finite input', () => {
    expect(formatDuration(-5)).toBe('00:00');
    expect(formatDuration(90.9)).toBe('01:30');
    expect(formatDuration(Number.NaN)).toBe('00:00');
  });
});

describe('formatMowDay', () => {
  it('formats short month + day in local time', () => {
    expect(formatMowDay(new Date(2026, 10, 28, 9, 0).getTime())).toBe('Nov 28');
    expect(formatMowDay(new Date(2026, 0, 3, 23, 59).getTime())).toBe('Jan 3');
  });
});

describe('formatMowDate', () => {
  it('formats an epoch as a short human date', () => {
    // Local-time construction so the assertion is timezone-independent.
    const epoch = new Date(2026, 6, 22, 9, 0).getTime(); // Jul 22, 2026
    expect(formatMowDate(epoch)).toBe('Jul 22, 2026');
  });
});

describe('formatTemp', () => {
  it('attaches an ASCII F unit (no degree sign) to a whole-degree reading', () => {
    expect(formatTemp(72)).toBe('72F');
  });

  it('renders a legit 0F reading (not dropped as falsy)', () => {
    expect(formatTemp(0)).toBe('0F');
  });
});

describe('formatMowDayHeading', () => {
  it('reads short month, day, weekday in uppercase with the ASCII separator', () => {
    // Local-time constructor so the expectation holds in any test timezone.
    expect(formatMowDayHeading(new Date(2026, 10, 28, 9, 14).getTime())).toBe('NOV 28 - SATURDAY');
    expect(formatMowDayHeading(new Date(2026, 6, 5, 23, 59).getTime())).toBe('JUL 5 - SUNDAY');
  });
});

describe('formatClockTime', () => {
  it('reads a 12-hour clock with no leading zero on the hour', () => {
    expect(formatClockTime(new Date(2026, 10, 28, 9, 14).getTime())).toBe('9:14 AM');
    expect(formatClockTime(new Date(2026, 10, 28, 13, 5).getTime())).toBe('1:05 PM');
  });

  it('reads midnight and noon as 12', () => {
    expect(formatClockTime(new Date(2026, 10, 28, 0, 7).getTime())).toBe('12:07 AM');
    expect(formatClockTime(new Date(2026, 10, 28, 12, 0).getTime())).toBe('12:00 PM');
  });
});

describe('formatWeekday', () => {
  it('names the local weekday', () => {
    expect(formatWeekday(new Date(2026, 10, 28, 9, 14).getTime())).toBe('Saturday');
    expect(formatWeekday(new Date(2026, 10, 29, 0, 0).getTime())).toBe('Sunday');
  });
});

describe('formatMonthHeading', () => {
  it('reads the full month and year, uppercase, in local time', () => {
    expect(formatMonthHeading(new Date(2026, 10, 28).getTime())).toBe('NOVEMBER 2026');
    expect(formatMonthHeading(new Date(2027, 0, 1, 0, 0).getTime())).toBe('JANUARY 2027');
    expect(formatMonthHeading(new Date(2026, 11, 31, 23, 59).getTime())).toBe('DECEMBER 2026');
  });
});

describe('formatThousands', () => {
  it('rounds and separates thousands without Intl', () => {
    expect(formatThousands(0)).toBe('0');
    expect(formatThousands(999)).toBe('999');
    expect(formatThousands(6200)).toBe('6,200');
    expect(formatThousands(146.6)).toBe('147');
    expect(formatThousands(1234567)).toBe('1,234,567');
  });
});

describe('formatCompact', () => {
  it('keeps whole numbers under a thousand', () => {
    expect(formatCompact(0)).toBe('0');
    expect(formatCompact(999.4)).toBe('999');
  });
  it('uses one decimal k from 1,000 and whole k from 10,000', () => {
    expect(formatCompact(4298)).toBe('4.3k');
    expect(formatCompact(43_000)).toBe('43k');
    expect(formatCompact(142_600)).toBe('143k');
  });
  it('uses one decimal M from a million', () => {
    expect(formatCompact(1_250_000)).toBe('1.3M');
  });
  it('a value that rounds up to the next unit takes that unit', () => {
    expect(formatCompact(999.5)).toBe('1.0k');
    expect(formatCompact(9_949)).toBe('9.9k');
    expect(formatCompact(9_950)).toBe('10k');
    expect(formatCompact(9_999)).toBe('10k');
    expect(formatCompact(999_499)).toBe('999k');
    expect(formatCompact(999_500)).toBe('1.0M');
    expect(formatCompact(999_999)).toBe('1.0M');
  });
  it('never renders a negative or a NaN', () => {
    expect(formatCompact(-5)).toBe('0');
    expect(formatCompact(Number.NaN)).toBe('0');
    expect(formatCompact(Number.POSITIVE_INFINITY)).toBe('0');
  });
});
