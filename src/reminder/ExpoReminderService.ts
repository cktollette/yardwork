import * as Notifications from 'expo-notifications';
import type { ReminderService } from './ReminderService';
import type { NotificationPermission } from './seasonRow';

/** The one scheduled notification's id, so rescheduling replaces it. */
export const REMINDER_ID = 'pre-emergent-reminder';
/** The Monthly Yard Report's notification id (D-120). */
export const REPORT_ID = 'monthly-report';

async function scheduleAt(id: string, at: number, content: { title: string; body: string }) {
  await Notifications.cancelScheduledNotificationAsync(id);
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { ...content, data: { kind: id } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
  });
}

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
    await scheduleAt(REMINDER_ID, at, content);
  },
  async cancel() {
    await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
  },
  async scheduleReport(at, content) {
    await scheduleAt(REPORT_ID, at, content);
  },
  async cancelReport() {
    await Notifications.cancelScheduledNotificationAsync(REPORT_ID);
  },
  onTap(onTap) {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const id = response.notification.request.identifier;
      if (id === REMINDER_ID || id === REPORT_ID) onTap();
    });
    return () => sub.remove();
  },
};
