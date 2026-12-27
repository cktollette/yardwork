/**
 * Apple's rating prompt behind a service interface (item 24). iOS decides
 * whether the prompt really shows (at most three times a year, never in
 * TestFlight), so a resolved request does not mean the user saw it.
 */
export interface RatingService {
  /** Whether this device can show the system prompt at all. */
  isAvailable(): Promise<boolean>;
  /** Ask iOS to show its prompt. */
  request(): Promise<void>;
}
