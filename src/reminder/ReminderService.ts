import type { NotificationPermission } from './seasonRow';

/**
 * The local-notification boundary (CLAUDE.md: external services sit behind an
 * interface). Local scheduling only: nothing leaves the phone and no push token
 * is ever requested.
 */
export interface ReminderService {
  /** The current notification permission, without prompting. */
  getPermission(): Promise<NotificationPermission>;
  /** Shows the iOS prompt when undetermined; resolves to the answer. */
  requestPermission(): Promise<NotificationPermission>;
  /** Replaces the one pre-emergent reminder with one at `at` (epoch ms). */
  schedule(at: number, content: { title: string; body: string }): Promise<void>;
  /** Removes the pre-emergent reminder, if any. */
  cancel(): Promise<void>;
  /** Replaces the one Monthly Yard Report notification with one at `at`. */
  scheduleReport(at: number, content: { title: string; body: string }): Promise<void>;
  /** Removes the Yard Report notification, if any. */
  cancelReport(): Promise<void>;
  /** Calls `onTap` when the user taps either notification; returns an unsubscribe. */
  onTap(onTap: () => void): () => void;
}
