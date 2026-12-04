/** Display formatting shared by the timer and the mow log. */

/**
 * The one duration format for every surface (Home, Log, Save mow, timer, banner,
 * share card): `MM:SS` zero-padded under one hour (`00:00`, `42:18`) and
 * `H:MM:SS` from one hour (`1:02:18`). Negatives clamp to zero; fractions floor.
 */
export function formatDuration(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * Format an epoch-ms timestamp as a short human date, e.g. "Jul 22, 2026".
 *
 * Built manually rather than via Intl so output is stable across the device
 * locales and Hermes builds we run on.
 */
export function formatMowDate(epochMs: number): string {
  const d = new Date(epochMs);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/** Format an epoch-ms timestamp as short month + day, e.g. "Nov 28" (local time). */
export function formatMowDay(epochMs: number): string {
  const d = new Date(epochMs);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

const WEEKDAYS = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
];

/** The weekday name in local time, e.g. "Saturday". */
export function formatWeekday(epochMs: number): string {
  return WEEKDAYS[new Date(epochMs).getDay()];
}

const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/**
 * The month heading for a Log group, already uppercase: full month and year in
 * local time, e.g. "NOVEMBER 2026".
 */
export function formatMonthHeading(epochMs: number): string {
  const d = new Date(epochMs);
  return `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`.toUpperCase();
}

/** Whole number with thousands separators, engine-independent (no Intl). */
export function formatThousands(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * ASCII compact number for a stat cell: 4298 -> "4.3k", 43000 -> "43k",
 * 1250000 -> "1.3M". Below 1,000 it is the rounded whole number.
 */
export function formatCompact(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  // Each unit is picked from the value as it will be shown, so a number that
  // rounds up to the next unit's floor takes that unit ("10k", never "10.0k").
  const whole = Math.round(n);
  if (whole < 1_000) return String(whole);
  if (Math.round(n / 100) < 100) return `${(n / 1_000).toFixed(1)}k`;
  if (Math.round(n / 1_000) < 1_000) return `${Math.round(n / 1_000)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

/**
 * The day heading for a mow's eyebrow, already uppercase: short month, day,
 * weekday in local time, e.g. "NOV 28 - SATURDAY".
 */
export function formatMowDayHeading(epochMs: number): string {
  const d = new Date(epochMs);
  return `${MONTHS[d.getMonth()]} ${d.getDate()} - ${WEEKDAYS[d.getDay()]}`.toUpperCase();
}

/**
 * Format an epoch-ms timestamp as a 12-hour local clock time with no leading
 * zero on the hour, e.g. "9:14 AM", "12:05 PM". Manual for the same reason as
 * formatMowDate: stable across locales and Hermes builds.
 */
export function formatClockTime(epochMs: number): string {
  const d = new Date(epochMs);
  const hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours % 12 === 0 ? 12 : hours % 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`;
}

/**
 * Format a captured temperature (whole degrees F) for display, e.g. 72 -> "72F".
 * ASCII only: no degree sign anywhere in app copy.
 * The value is already rounded at capture time; this only attaches the unit.
 */
export function formatTemp(tempF: number): string {
  return `${tempF}F`;
}
