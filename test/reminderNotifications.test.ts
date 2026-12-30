import { describe, expect, it, jest } from "@jest/globals";
import * as Notifications from "expo-notifications";
import type { Reminder } from "../src/data/reminders/model";
import type { ReminderRepository } from "../src/data/reminders/repository";
import { ReminderNotificationService } from "../src/data/reminders/notifications";

jest.mock("expo-notifications", () => ({
  ...(jest.requireActual("expo-notifications") as Record<string, unknown>),
  setNotificationHandler: jest.fn(),
}));

const reminder: Reminder = {
  id: 12,
  task: "Call the clinic",
  dueDate: "2030-04-05",
  dueTime: "12:05",
  advanceNoticeMinutes: 5,
  createdAt: "2030-04-01T00:00:00.000Z",
  updatedAt: "2030-04-01T00:00:00.000Z",
  isCompleted: false,
  notificationId: null,
};

function setup(options: { granted?: boolean; now?: number } = {}) {
  const storedId = { value: reminder.notificationId };
  let currentTime = options.now ?? new Date(2030, 3, 5, 11, 0).getTime();
  const repository = {
    setNotificationId: jest.fn(async (_id: number, value: string | null) => {
      storedId.value = value;
      return true;
    }),
    deleteReminder: jest.fn(async () => true),
    completeReminder: jest.fn(async () => true),
    listReminders: jest.fn(async () => [reminder]),
  } as unknown as ReminderRepository;
  const notifications = {
    getPermissionsAsync: jest.fn(async () => ({ granted: options.granted ?? true })),
    requestPermissionsAsync: jest.fn(async () => ({ granted: options.granted ?? true })),
    setNotificationChannelAsync: jest.fn(async () => null),
    getNotificationChannelAsync: jest.fn(async () => null),
    getAllScheduledNotificationsAsync: jest.fn(async () => []),
    scheduleNotificationAsync: jest.fn(async (_request: unknown) => "notification-1"),
    cancelScheduledNotificationAsync: jest.fn(async (_identifier: string) => undefined),
  };
  const service = new ReminderNotificationService(
    repository,
    notifications as never,
    () => currentTime,
    true,
  );
  return { service, repository, notifications, storedId, setNow: (value: number) => { currentTime = value; } };
}

describe("ReminderNotificationService", () => {
  it("schedules one task notification at the configured advance-notice time", async () => {
    const { service, notifications, repository } = setup();
    await expect(service.scheduleReminder(reminder)).resolves.toBe("scheduled");
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledWith({
      content: {
        title: "Reminder",
        body: "Call the clinic",
        data: { reminderId: 12, kind: "reminder" },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(2030, 3, 5, 12, 0),
        channelId: "reminders",
        delivery: "bestEffort",
      },
    });
    expect(repository.setNotificationId).toHaveBeenLastCalledWith(12, "notification-1");
  });

  it("does not schedule an alert when the configured advance time has passed", async () => {
    const { service, notifications, repository } = setup({ now: new Date(2030, 3, 5, 12, 1).getTime() });
    await expect(service.scheduleReminder(reminder)).resolves.toBe("advance-time-passed");
    expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(repository.setNotificationId).toHaveBeenCalledWith(12, null);
  });

  it("cancels the previous notification before rescheduling an edit", async () => {
    const { service, notifications, repository } = setup();
    await service.scheduleReminder({ ...reminder, notificationId: "notification-old" });
    expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith("notification-old");
    expect(repository.setNotificationId).toHaveBeenNthCalledWith(1, 12, null);
    expect(repository.setNotificationId).toHaveBeenLastCalledWith(12, "notification-1");
  });

  it("replaces the current alert with a notification exactly two minutes from each snooze", async () => {
    const { service, notifications, setNow } = setup();
    await service.snooze({ ...reminder, notificationId: "notification-old" });
    expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith("notification-old");
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
      content: expect.objectContaining({ body: reminder.task, data: { reminderId: 12, kind: "snooze" } }),
      trigger: expect.objectContaining({ date: new Date(new Date(2030, 3, 5, 11, 0).getTime() + 120_000) }),
    }));
    setNow(new Date(2030, 3, 5, 11, 0, 30).getTime());
    await service.snooze({ ...reminder, notificationId: "notification-1" });
    expect(notifications.cancelScheduledNotificationAsync).toHaveBeenLastCalledWith("notification-1");
    expect(notifications.scheduleNotificationAsync).toHaveBeenLastCalledWith(expect.objectContaining({
      trigger: expect.objectContaining({ date: new Date(new Date(2030, 3, 5, 11, 0, 30).getTime() + 120_000) }),
    }));
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
  });

  it("cancels notifications when a reminder is deleted or completed", async () => {
    const { service, notifications, repository } = setup();
    const activeReminder = { ...reminder, notificationId: "notification-old" };
    await service.deleteReminder(activeReminder);
    await service.completeReminder(activeReminder);
    expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(2);
    expect(repository.deleteReminder).toHaveBeenCalledWith(12);
    expect(repository.completeReminder).toHaveBeenCalledWith(12);
  });

  it("restores a future notification that is missing after app restart", async () => {
    const { service, repository, notifications } = setup();
    (repository.listReminders as jest.MockedFunction<() => Promise<Reminder[]>>).mockResolvedValue([
      { ...reminder, notificationId: "missing-after-restart" },
    ]);
    await service.reconcile();
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(repository.setNotificationId).toHaveBeenLastCalledWith(12, "notification-1");
  });

  it("reports disabled permission during startup without showing a permission prompt", async () => {
    const { service, notifications } = setup({ granted: false });
    await expect(service.reconcile()).resolves.toEqual(["permission-denied"]);
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it("leaves the reminder without a notification when permission is denied", async () => {
    const { service, notifications, repository } = setup({ granted: false });
    await expect(service.scheduleReminder(reminder)).resolves.toBe("permission-denied");
    expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(repository.setNotificationId).toHaveBeenCalledWith(12, null);
  });

  it("propagates scheduling failures and does not persist a notification identifier", async () => {
    const { service, notifications, repository } = setup();
    notifications.scheduleNotificationAsync.mockRejectedValue(new Error("native scheduler failed"));
    await expect(service.scheduleReminder(reminder)).rejects.toThrow("native scheduler failed");
    expect(repository.setNotificationId).not.toHaveBeenCalled();
  });

  it("cancels a native alert if persisting its identifier fails", async () => {
    const { service, notifications, repository } = setup();
    (repository.setNotificationId as jest.MockedFunction<(id: number, notificationId: string | null) => Promise<boolean>>)
      .mockRejectedValue(new Error("database update failed"));
    await expect(service.scheduleReminder(reminder)).rejects.toThrow("database update failed");
    expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith("notification-1");
  });
});
