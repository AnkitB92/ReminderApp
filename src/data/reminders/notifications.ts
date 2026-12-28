import * as Notifications from "expo-notifications";
import { AndroidImportance, SchedulableTriggerInputTypes } from "expo-notifications";
import { Platform } from "react-native";
import type { ReminderRepository } from "./repository";
import type { Reminder } from "./model";

export const REMINDER_NOTIFICATION_CHANNEL = "reminders";
export const SNOOZE_MINUTES = 2;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

type NotificationRequest = {
  identifier: string;
  content: { data?: { reminderId?: number; kind?: string } };
};

type NotificationPort = {
  getPermissionsAsync: () => Promise<{ granted: boolean }>;
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  setNotificationChannelAsync: (id: string, channel: {
    name: string;
    importance: number;
    vibrationPattern: number[];
    lightColor: string;
  }) => Promise<unknown>;
  getAllScheduledNotificationsAsync: () => Promise<NotificationRequest[]>;
  scheduleNotificationAsync: (request: {
    content: { title: string; body: string; data: { reminderId: number; kind: string } };
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE;
      date: Date;
      channelId: string;
      delivery: "bestEffort";
    };
  }) => Promise<string>;
  cancelScheduledNotificationAsync: (identifier: string) => Promise<void>;
};

const expoNotificationPort: NotificationPort = {
  getPermissionsAsync: Notifications.getPermissionsAsync,
  requestPermissionsAsync: Notifications.requestPermissionsAsync,
  setNotificationChannelAsync: Notifications.setNotificationChannelAsync,
  getAllScheduledNotificationsAsync: Notifications.getAllScheduledNotificationsAsync,
  scheduleNotificationAsync: Notifications.scheduleNotificationAsync,
  cancelScheduledNotificationAsync: Notifications.cancelScheduledNotificationAsync,
};

export type ReminderScheduleResult = "scheduled" | "advance-time-passed" | "permission-denied" | "completed";

export class ReminderNotificationService {
  constructor(
    private readonly repository: ReminderRepository,
    private readonly notifications: NotificationPort = expoNotificationPort,
    private readonly now: () => number = Date.now,
    private readonly isAndroid: boolean = Platform.OS === "android",
  ) {}

  getNotificationTime(reminder: Reminder): number {
    const [year, month, day] = reminder.dueDate.split("-").map(Number);
    const [hour, minute] = reminder.dueTime.split(":").map(Number);
    return new Date(year, month - 1, day, hour, minute).getTime() - reminder.advanceNoticeMinutes * 60_000;
  }

  async scheduleReminder(reminder: Reminder, requestPermission = true): Promise<ReminderScheduleResult> {
    await this.cancelStoredNotification(reminder);
    if (reminder.isCompleted) return "completed";
    const notificationTime = this.getNotificationTime(reminder);
    if (notificationTime <= this.now()) {
      await this.repository.setNotificationId(reminder.id, null);
      return "advance-time-passed";
    }
    if (!(await this.hasPermission(requestPermission))) {
      await this.repository.setNotificationId(reminder.id, null);
      return "permission-denied";
    }

    const notificationId = await this.schedule(reminder, new Date(notificationTime), "reminder");
    try {
      const persisted = await this.repository.setNotificationId(reminder.id, notificationId);
      if (!persisted) throw new Error("Reminder no longer exists.");
    } catch (error) {
      await this.notifications.cancelScheduledNotificationAsync(notificationId);
      throw error;
    }
    return "scheduled";
  }

  async snooze(reminder: Reminder): Promise<ReminderScheduleResult> {
    if (reminder.isCompleted) return "completed";
    await this.cancelStoredNotification(reminder);
    if (!(await this.hasPermission(true))) {
      await this.repository.setNotificationId(reminder.id, null);
      return "permission-denied";
    }
    const notificationId = await this.schedule(
      reminder,
      new Date(this.now() + SNOOZE_MINUTES * 60_000),
      "snooze",
    );
    try {
      const persisted = await this.repository.setNotificationId(reminder.id, notificationId);
      if (!persisted) throw new Error("Reminder no longer exists.");
    } catch (error) {
      await this.notifications.cancelScheduledNotificationAsync(notificationId);
      throw error;
    }
    return "scheduled";
  }

  async deleteReminder(reminder: Reminder): Promise<boolean> {
    await this.cancelStoredNotification(reminder);
    return this.repository.deleteReminder(reminder.id);
  }

  async completeReminder(reminder: Reminder): Promise<boolean> {
    await this.cancelStoredNotification(reminder);
    return this.repository.completeReminder(reminder.id);
  }

  async reconcile(): Promise<ReminderScheduleResult[]> {
    const reminders = await this.repository.listReminders();
    const scheduled = await this.notifications.getAllScheduledNotificationsAsync();
    const byId = new Map(scheduled.map((request) => [request.identifier, request]));
    const activeNotifications = new Map<number, string | null>();
    const results: ReminderScheduleResult[] = [];

    for (const reminder of reminders) {
      if (reminder.isCompleted) {
        await this.cancelStoredNotification(reminder);
        continue;
      }
      activeNotifications.set(reminder.id, reminder.notificationId);
      if (reminder.notificationId && byId.has(reminder.notificationId)) continue;
      if (reminder.notificationId) await this.repository.setNotificationId(reminder.id, null);
      results.push(await this.scheduleReminder({ ...reminder, notificationId: null }, false));
    }

    for (const request of scheduled) {
      const reminderId = request.content.data?.reminderId;
      if (reminderId && activeNotifications.get(reminderId) !== request.identifier) {
        await this.notifications.cancelScheduledNotificationAsync(request.identifier);
      }
    }
    return results;
  }

  private async cancelStoredNotification(reminder: Reminder): Promise<void> {
    if (reminder.notificationId) {
      await this.notifications.cancelScheduledNotificationAsync(reminder.notificationId);
      await this.repository.setNotificationId(reminder.id, null);
    }
  }

  private async hasPermission(requestPermission: boolean): Promise<boolean> {
    if (this.isAndroid) {
      await this.notifications.setNotificationChannelAsync(REMINDER_NOTIFICATION_CHANNEL, {
        name: "Reminders",
        importance: AndroidImportance.DEFAULT,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#1769aa",
      });
    }
    const permission = await this.notifications.getPermissionsAsync();
    if (permission.granted) return true;
    return requestPermission && (await this.notifications.requestPermissionsAsync()).granted;
  }

  private schedule(reminder: Reminder, date: Date, kind: "reminder" | "snooze"): Promise<string> {
    return this.notifications.scheduleNotificationAsync({
      content: {
        title: "Reminder",
        body: reminder.task,
        data: { reminderId: reminder.id, kind },
      },
      trigger: {
        type: SchedulableTriggerInputTypes.DATE,
        date,
        channelId: REMINDER_NOTIFICATION_CHANNEL,
        delivery: "bestEffort",
      },
    });
  }
}
