export const DEFAULT_ADVANCE_NOTICE_MINUTES = 5;

export interface ReminderFields {
  task: string;
  dueDate: string;
  dueTime: string;
  advanceNoticeMinutes: number;
}

export interface Reminder extends ReminderFields {
  id: number;
  createdAt: string;
  updatedAt: string;
  isCompleted: boolean;
  notificationId: string | null;
}

export type CreateReminderInput = Omit<ReminderFields, "advanceNoticeMinutes"> & {
  advanceNoticeMinutes?: number;
};
export type ReminderUpdate = Partial<ReminderFields>;

export class ReminderValidationError extends Error {
  constructor(
    message: string,
    readonly field: keyof ReminderFields,
  ) {
    super(message);
    this.name = "ReminderValidationError";
  }
}

function validateTask(value: unknown): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ReminderValidationError("Task cannot be empty.", "task");
  }

  return value.trim();
}

function validateDate(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ReminderValidationError("Date must use YYYY-MM-DD format.", "dueDate");
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new ReminderValidationError("Date must be a real calendar date.", "dueDate");
  }

  return value;
}

function validateTime(value: unknown): string {
  if (typeof value !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new ReminderValidationError("Time must use 24-hour HH:mm format.", "dueTime");
  }

  return value;
}

function validateAdvanceNotice(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new ReminderValidationError(
      "Advance notice must be a non-negative whole number of minutes.",
      "advanceNoticeMinutes",
    );
  }

  return value;
}

export function normalizeCreateReminderInput(input: CreateReminderInput): ReminderFields {
  return {
    task: validateTask(input.task),
    dueDate: validateDate(input.dueDate),
    dueTime: validateTime(input.dueTime),
    advanceNoticeMinutes: validateAdvanceNotice(
      input.advanceNoticeMinutes === undefined
        ? DEFAULT_ADVANCE_NOTICE_MINUTES
        : input.advanceNoticeMinutes,
    ),
  };
}

export function normalizeReminderUpdate(input: ReminderUpdate): ReminderUpdate {
  const update: ReminderUpdate = {};

  if (input.task !== undefined) update.task = validateTask(input.task);
  if (input.dueDate !== undefined) update.dueDate = validateDate(input.dueDate);
  if (input.dueTime !== undefined) update.dueTime = validateTime(input.dueTime);
  if (input.advanceNoticeMinutes !== undefined) {
    update.advanceNoticeMinutes = validateAdvanceNotice(input.advanceNoticeMinutes);
  }

  if (Object.keys(update).length === 0) {
    throw new ReminderValidationError("At least one reminder field must be updated.", "task");
  }

  return update;
}

export function validateReminderId(id: number): number {
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new Error("Reminder id must be a positive integer.");
  }

  return id;
}
