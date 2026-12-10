import { isPreEmergent, type JobRecord } from './job';

/**
 * A pre-emergent application's details (docs/design/pre-emergent.md, section
 * 1). Product-neutral: the product is the user's own label, never chosen from a
 * list. Every part is optional. No UI, no persistence.
 */

/** Rate units, all per 1,000 sq ft. */
export type PreEmergentRateUnit = 'lb_per_k' | 'oz_per_k' | 'floz_per_k';

export interface PreEmergentRate {
  value: number;
  unit: PreEmergentRateUnit;
}

export interface PreEmergentDetails {
  /** The name on the bag, trimmed, 1 to 60 characters. */
  product?: string;
  rate?: PreEmergentRate;
  /** Answered yes or no; absent when not answered. Never defaulted. */
  wateredIn?: boolean;
}

/** Unit chips, in order, with their chip labels. `lb` is the form's default. */
export const RATE_UNITS: readonly { value: PreEmergentRateUnit; label: string }[] = [
  { value: 'lb_per_k', label: 'lb' },
  { value: 'oz_per_k', label: 'oz' },
  { value: 'floz_per_k', label: 'fl oz' },
];
export const DEFAULT_RATE_UNIT: PreEmergentRateUnit = 'lb_per_k';

export const MAX_PRODUCT_LENGTH = 60;
export const MAX_RATE = 99;

const isUnit = (v: unknown): v is PreEmergentRateUnit => RATE_UNITS.some((u) => u.value === v);

const RATE_RE = /^(\d+(\.\d{0,3})?|\.\d{1,3})$/;

/**
 * Parse the rate field: `0.37` or `.37`, at most 3 decimal places, positive and
 * at most 99. Returns null for anything else (the form shows `Enter a rate
 * like 0.37`). An empty field is not a rate: the caller treats it as none.
 */
export function parseRate(text: string): number | null {
  const t = text.trim();
  if (!RATE_RE.test(t)) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0 || n > MAX_RATE) return null;
  return n;
}

/** Trim a product name; blank is none, and it is cut to 60 characters. */
export function normalizeProduct(text: unknown): string | undefined {
  if (typeof text !== 'string') return undefined;
  const t = text.trim().slice(0, MAX_PRODUCT_LENGTH).trim();
  return t.length > 0 ? t : undefined;
}

/** `lb / 1,000 sq ft`, for a unit. */
export function rateUnitLabel(unit: PreEmergentRateUnit): string {
  const label = RATE_UNITS.find((u) => u.value === unit)?.label ?? unit;
  return `${label} / 1,000 sq ft`;
}

/** `0.37 oz / 1,000 sq ft`. Up to three decimals, trailing zeros dropped. */
export function formatRate(rate: PreEmergentRate): string {
  const value = String(Number(rate.value.toFixed(3)));
  return `${value} ${rateUnitLabel(rate.unit)}`;
}

function warn(message: string): void {
  if (__DEV__) console.warn(`[pre-emergent] ${message}`);
}

/**
 * Build the stored details from what was entered, dropping empty parts.
 * Undefined when nothing was entered (the record then stores no field).
 */
export function buildPreEmergent(input: {
  product?: string;
  rate?: number | null;
  unit?: PreEmergentRateUnit;
  wateredIn?: boolean;
}): PreEmergentDetails | undefined {
  const product = normalizeProduct(input.product);
  const rate =
    input.rate != null && input.unit && isUnit(input.unit)
      ? { value: input.rate, unit: input.unit }
      : undefined;
  const details: PreEmergentDetails = {
    ...(product ? { product } : {}),
    ...(rate ? { rate } : {}),
    ...(typeof input.wateredIn === 'boolean' ? { wateredIn: input.wateredIn } : {}),
  };
  return Object.keys(details).length > 0 ? details : undefined;
}

/**
 * The details of a stored record, tolerant: {} for any other job. A malformed
 * part (wrong type, a rate without a known unit or out of range, a blank
 * product) is dropped and dev-logged; the session still loads.
 */
export function preEmergentOf(record: JobRecord & { preEmergent?: unknown }): PreEmergentDetails {
  if (!isPreEmergent(record)) return {};
  const raw = record.preEmergent;
  if (raw == null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    warn('dropped a malformed preEmergent');
    return {};
  }
  const r = raw as Record<string, unknown>;
  const out: PreEmergentDetails = {};

  if (r.product !== undefined) {
    const product = normalizeProduct(r.product);
    if (product) out.product = product;
    else warn('dropped a malformed product');
  }
  if (r.rate !== undefined) {
    const rate = r.rate as Record<string, unknown> | null;
    const value = rate && typeof rate === 'object' ? rate.value : undefined;
    const unit = rate && typeof rate === 'object' ? rate.unit : undefined;
    // Rounded to the 3 decimals the field takes, so a stored value always
    // loads back into the edit form as a rate it accepts.
    const rounded = typeof value === 'number' ? Number(value.toFixed(3)) : NaN;
    if (Number.isFinite(rounded) && rounded > 0 && rounded <= MAX_RATE && isUnit(unit)) {
      out.rate = { value: rounded, unit };
    } else {
      warn('dropped a malformed rate');
    }
  }
  if (r.wateredIn !== undefined) {
    if (typeof r.wateredIn === 'boolean') out.wateredIn = r.wateredIn;
    else warn('dropped a malformed wateredIn');
  }
  return out;
}

/** Normalize details for storage: malformed or empty parts dropped; undefined when none remain. */
export function normalizePreEmergent(details: unknown): PreEmergentDetails | undefined {
  const out = preEmergentOf({ job: 'pre_emergent', preEmergent: details });
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Whether a record carries any pre-emergent detail (for the job-change confirm). */
export function hasPreEmergentFields(record: JobRecord & { preEmergent?: unknown }): boolean {
  return Object.keys(preEmergentOf(record)).length > 0;
}

/**
 * The information line for a pre-emergent: product and rate joined by ` - `
 * (`Prodiamine - 0.37 oz / 1,000 sq ft`); either alone; '' with neither.
 */
export function productAndRate(details: PreEmergentDetails): string {
  return [details.product, details.rate ? formatRate(details.rate) : undefined]
    .filter((x): x is string => !!x)
    .join(' - ');
}
