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
  getPermissionsAsync: () => Promise<{
    granted: boolean;
    status?: string;
    canAskAgain?: boolean;
    android?: { importance: number };
  }>;
  requestPermissionsAsync: () => Promise<{
    granted: boolean;
    status?: string;
    canAskAgain?: boolean;
    android?: { importance: number };
  }>;
  setNotificationChannelAsync: (id: string, channel: {
    name: string;
    importance: number;
    vibrationPattern: number[];
    lightColor: string;
  }) => Promise<unknown>;
  getNotificationChannelAsync: (id: string) => Promise<unknown>;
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
  getNotificationChannelAsync: Notifications.getNotificationChannelAsync,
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
    let stage = "cancel-existing";
    let scheduledId: string | undefined;
    try {
      await this.cancelStoredNotification(reminder);
      if (reminder.isCompleted) return "completed";
      const notificationTime = this.getNotificationTime(reminder);
      if (notificationTime <= this.now()) {
        stage = "clear-expired-notification-id";
        await this.repository.setNotificationId(reminder.id, null);
        return "advance-time-passed";
      }
      if (!(await this.hasPermission(requestPermission, "schedule", (nextStage) => { stage = nextStage; }))) {
        stage = "clear-denied-notification-id";
        await this.repository.setNotificationId(reminder.id, null);
        return "permission-denied";
      }

      stage = "native-schedule";
      this.logInfo("schedule", "request", {
        triggerType: "date",
        triggerAt: new Date(notificationTime).toISOString(),
        channelId: REMINDER_NOTIFICATION_CHANNEL,
        delivery: "bestEffort",
      });
      scheduledId = await this.schedule(reminder, new Date(notificationTime), "reminder");
      this.logInfo("schedule", "scheduled", { notificationId: scheduledId });
      stage = "persist-notification-id";
      const persisted = await this.repository.setNotificationId(reminder.id, scheduledId);
      if (!persisted) throw new Error("Reminder no longer exists.");
      return "scheduled";
    } catch (error) {
      this.logFailure("schedule", stage, error);
      if (scheduledId) {
        try {
          await this.notifications.cancelScheduledNotificationAsync(scheduledId);
        } catch (cancelError) {
          this.logFailure("schedule", "cancel-unpersisted-notification", cancelError);
        }
      }
      throw error;
    }
  }

  async snooze(reminder: Reminder): Promise<ReminderScheduleResult> {
    let stage = "cancel-existing";
    let scheduledId: string | undefined;
    try {
      if (reminder.isCompleted) return "completed";
      await this.cancelStoredNotification(reminder);
      if (!(await this.hasPermission(true, "snooze", (nextStage) => { stage = nextStage; }))) {
        stage = "clear-denied-notification-id";
        await this.repository.setNotificationId(reminder.id, null);
        return "permission-denied";
      }
      const notificationTime = this.now() + SNOOZE_MINUTES * 60_000;
      stage = "native-schedule";
      this.logInfo("snooze", "request", {
        triggerType: "date",
        triggerAt: new Date(notificationTime).toISOString(),
        channelId: REMINDER_NOTIFICATION_CHANNEL,
        delivery: "bestEffort",
      });
      scheduledId = await this.schedule(reminder, new Date(notificationTime), "snooze");
      this.logInfo("snooze", "scheduled", { notificationId: scheduledId });
      stage = "persist-notification-id";
      const persisted = await this.repository.setNotificationId(reminder.id, scheduledId);
      if (!persisted) throw new Error("Reminder no longer exists.");
      return "scheduled";
    } catch (error) {
      this.logFailure("snooze", stage, error);
      if (scheduledId) {
        try {
          await this.notifications.cancelScheduledNotificationAsync(scheduledId);
        } catch (cancelError) {
          this.logFailure("snooze", "cancel-unpersisted-notification", cancelError);
        }
      }
      throw error;
    }
  }

  async deleteReminder(reminder: Reminder): Promise<boolean> {
    try {
      await this.cancelStoredNotification(reminder);
      return this.repository.deleteReminder(reminder.id);
    } catch (error) {
      this.logFailure("delete", "cancel-existing", error);
      throw error;
    }
  }

  async completeReminder(reminder: Reminder): Promise<boolean> {
    try {
      await this.cancelStoredNotification(reminder);
      return this.repository.completeReminder(reminder.id);
    } catch (error) {
      this.logFailure("complete", "cancel-existing", error);
      throw error;
    }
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
      this.logInfo("cancel", "request", { notificationId: reminder.notificationId });
      await this.notifications.cancelScheduledNotificationAsync(reminder.notificationId);
      await this.repository.setNotificationId(reminder.id, null);
    }
  }

  private async hasPermission(
    requestPermission: boolean,
    operation: "schedule" | "snooze",
    setStage: (stage: string) => void,
  ): Promise<boolean> {
    if (this.isAndroid) {
      setStage("configure-channel");
      const channel = await this.notifications.setNotificationChannelAsync(REMINDER_NOTIFICATION_CHANNEL, {
          name: "Reminders",
          importance: AndroidImportance.DEFAULT,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: "#1769aa",
        }) as { id?: string; importance?: number } | null;
      this.logInfo(operation, "channel-configured", {
        channelId: channel?.id ?? REMINDER_NOTIFICATION_CHANNEL,
        importance: channel?.importance ?? AndroidImportance.DEFAULT,
      });
      if (__DEV__) {
        try {
          const currentChannel = await this.notifications.getNotificationChannelAsync(REMINDER_NOTIFICATION_CHANNEL) as {
            id?: string;
            importance?: number;
            sound?: string | null;
            vibrationEnabled?: boolean;
          } | null;
          this.logInfo(operation, "channel-status", currentChannel ? {
            channelId: currentChannel.id,
            importance: currentChannel.importance,
            soundEnabled: Boolean(currentChannel.sound),
            vibrationEnabled: currentChannel.vibrationEnabled,
          } : { channelFound: false });
        } catch (error) {
          this.logFailure(operation, "read-channel-status", error);
        }
      }
    }
    setStage("check-permission");
    const permission = await this.notifications.getPermissionsAsync();
    this.logInfo(operation, "permission-status", {
      status: permission.status,
      granted: permission.granted,
      canAskAgain: permission.canAskAgain,
      androidImportance: permission.android?.importance,
    });
    if (permission.granted) return true;
    if (!requestPermission) return false;
    setStage("request-permission");
    const requested = await this.notifications.requestPermissionsAsync();
    this.logInfo(operation, "permission-result", {
      status: requested.status,
      granted: requested.granted,
      canAskAgain: requested.canAskAgain,
      androidImportance: requested.android?.importance,
    });
    return requested.granted;
  }

  private logInfo(operation: string, stage: string, details: Record<string, unknown>): void {
    if (__DEV__) console.info(`[Reminder notifications] ${operation}: ${stage}`, details);
  }

  private logFailure(operation: string, stage: string, error: unknown): void {
    if (!__DEV__) return;
    const failure = error instanceof Error
      ? { name: error.name, message: error.message }
      : { name: "UnknownError", message: String(error) };
    console.error(`[Reminder notifications] ${operation} failed at ${stage}`, failure);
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
