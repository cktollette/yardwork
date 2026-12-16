/**
 * Daily temperature boundary (app track item 11, mow timing from temperature).
 *
 * Both models the spec can pick (turf growth potential, or growing degree
 * days) need the same input: each day's high and low at the lawn, from the
 * last mow up to today and a few days ahead. All network access for it lives
 * behind this interface, like `WeatherService`, so the provider can change
 * without touching the model or a screen.
 */

/** One calendar day's high and low at a location. */
export type DailyTemperature = {
  /** The local calendar day at the location, `YYYY-MM-DD`. */
  date: string;
  /** Daily high in F. */
  highF: number;
  /** Daily low in F. */
  lowF: number;
  /**
   * The day's total rainfall in inches (Smart checklists, D-117): past days
   * measured, today and later forecast. Absent when the provider gave none
   * for the day; a missing amount is never read as a dry day.
   */
  rainIn?: number;
};

export type DailyTemperatureRange = {
  /** Whole days before today, today excluded. Clamped to the provider's limit. */
  pastDays: number;
  /** Whole days from today, today included. Clamped to the provider's limit. */
  forecastDays: number;
};

export interface DailyTemperatureService {
  /**
   * Daily highs and lows for a coordinate, oldest first, or `null` when no
   * reading is available (non-200, timeout, network error, malformed body).
   * A day the provider has no value for is left out rather than guessed, so
   * a caller that sums over a span must check the dates run without a gap
   * (and gate or count the missing days) before trusting the sum.
   * Never throws: callers treat `null` as "no data" and show their gate.
   */
  getDailyTemperatures(
    lat: number,
    lon: number,
    range: DailyTemperatureRange,
  ): Promise<DailyTemperature[] | null>;
}
