/**
 * In-app feedback: a prefilled email the user sends from their own mail app.
 *
 * Deliberately not a network call. The published privacy policy says the app
 * operates no servers and collects nothing in-app, so feedback leaves the device
 * only when the user presses Send in Mail (D-092). Pure and ASCII only.
 */

/** The public contact address, the same one the site and privacy policy publish. */
export const FEEDBACK_EMAIL = 'klippaapp@gmail.com';

/** Fixed subject so feedback is filterable in the inbox. */
export const FEEDBACK_SUBJECT = 'Klippa feedback';

export interface FeedbackContext {
  /** Marketing version, e.g. "1.0.0". */
  appVersion: string;
  /**
   * Build number of the installed binary, e.g. "18". Absent when the platform
   * does not report one; the line then carries the version alone.
   */
  buildNumber?: string | null;
  /** Platform name as shown to the user, e.g. "iOS". */
  osName: string;
  /** OS version, e.g. "18.2". */
  osVersion: string;
}

/**
 * One diagnostics line: "Klippa 1.0.0 (18) - iOS 18.2". Visible to the user
 * before they send. The build number tells TestFlight builds of the same
 * version apart; without one the line reads "Klippa 1.0.0 - iOS 18.2".
 */
export function feedbackDiagnosticsLine({
  appVersion,
  buildNumber,
  osName,
  osVersion,
}: FeedbackContext): string {
  const build = typeof buildNumber === 'string' ? buildNumber.trim() : '';
  const version = build ? `${appVersion} (${build})` : appVersion;
  return `Klippa ${version} - ${osName} ${osVersion}`;
}

/**
 * Body prefill: blank space to type in, then the diagnostics line under a rule.
 * Line breaks are CRLF, which is what RFC 6068 specifies for mailto bodies and
 * what third-party mail apps handle most consistently.
 */
export function feedbackBody(context: FeedbackContext): string {
  return `\r\n\r\n\r\n--\r\n${feedbackDiagnosticsLine(context)}`;
}

/** The full mailto: URL, subject and body percent-encoded. */
export function buildFeedbackMailto(context: FeedbackContext): string {
  const subject = encodeURIComponent(FEEDBACK_SUBJECT);
  const body = encodeURIComponent(feedbackBody(context));
  return `mailto:${FEEDBACK_EMAIL}?subject=${subject}&body=${body}`;
}
