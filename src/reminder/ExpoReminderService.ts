import * as Notifications from 'expo-notifications';
import type { ReminderService } from './ReminderService';
import type { NotificationPermission } from './seasonRow';

/** The one scheduled notification's id, so rescheduling replaces it. */
export const REMINDER_ID = 'pre-emergent-reminder';

function toPermission(status: Notifications.PermissionStatus | string): NotificationPermission {
  if (status === 'granted') return 'granted';
  if (status === 'denied') return 'denied';
  return 'undetermined';
}

/** A reminder that arrives while the app is open still shows as a banner. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export const expoReminderService: ReminderService = {
  async getPermission() {
    return toPermission((await Notifications.getPermissionsAsync()).status);
  },
  async requestPermission() {
    // Alerts only: no badge, no sound, no provisional, no push token.
    const result = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: false },
    });
    return toPermission(result.status);
  },
  async schedule(at, content) {
    await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
    await Notifications.scheduleNotificationAsync({
      identifier: REMINDER_ID,
      content: { ...content, data: { kind: REMINDER_ID } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  },
  async cancel() {
    await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
  },
  onTap(onTap) {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      if (response.notification.request.identifier === REMINDER_ID) onTap();
    });
    return () => sub.remove();
  },
};
