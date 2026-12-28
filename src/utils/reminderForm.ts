import {
  normalizeCreateReminderInput,
  type Reminder,
  type ReminderFields,
} from "../data/reminders/model";

export interface ReminderFormValues {
  task: string;
  dueDate: string;
  dueTime: string;
  advanceNoticeMinutes: string;
}

function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function createReminderForm(now: Date = new Date()): ReminderFormValues {
  return {
    task: "",
    dueDate: formatLocalDate(now),
    dueTime: "",
    advanceNoticeMinutes: "5",
  };
}

export function reminderToForm(reminder: Reminder): ReminderFormValues {
  return {
    task: reminder.task,
    dueDate: reminder.dueDate,
    dueTime: reminder.dueTime,
    advanceNoticeMinutes: String(reminder.advanceNoticeMinutes),
  };
}

export function reminderFormToFields(values: ReminderFormValues): ReminderFields {
  const advanceNoticeMinutes = values.advanceNoticeMinutes.trim();

  return normalizeCreateReminderInput({
    task: values.task,
    dueDate: values.dueDate,
    dueTime: values.dueTime,
    ...(advanceNoticeMinutes === "" ? {} : { advanceNoticeMinutes: Number(advanceNoticeMinutes) }),
  });
}
