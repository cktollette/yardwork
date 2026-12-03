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

/**
 * Format a captured temperature (whole degrees F) for display, e.g. 72 -> "72F".
 * ASCII only: no degree sign anywhere in app copy.
 * The value is already rounded at capture time; this only attaches the unit.
 */
export function formatTemp(tempF: number): string {
  return `${tempF}F`;
}
