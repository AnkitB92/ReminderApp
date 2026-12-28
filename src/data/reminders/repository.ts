import type { SQLiteDatabase } from "expo-sqlite";
import {
  normalizeCreateReminderInput,
  normalizeReminderUpdate,
  validateReminderId,
  type CreateReminderInput,
  type Reminder,
  type ReminderFields,
  type ReminderUpdate,
} from "./model";

type ReminderRow = {
  id: number;
  task: string;
  due_date: string;
  due_time: string;
  advance_notice_minutes: number;
  is_completed?: number;
  notification_id?: string | null;
  created_at: string;
  updated_at: string;
};

export type ReminderPersistenceOperation = "initialize" | "create" | "list" | "read" | "update" | "delete";

export class ReminderPersistenceError extends Error {
  constructor(
    readonly operation: ReminderPersistenceOperation,
    readonly cause: unknown,
  ) {
    super(`Reminder persistence failed during ${operation}.`);
    this.name = "ReminderPersistenceError";
  }
}

const SELECT_COLUMNS = `
  id,
  task,
  due_date,
  due_time,
  advance_notice_minutes,
  is_completed,
  notification_id,
  created_at,
  updated_at
`;

function toReminder(row: ReminderRow): Reminder {
  return {
    id: row.id,
    task: row.task,
    dueDate: row.due_date,
    dueTime: row.due_time,
    advanceNoticeMinutes: row.advance_notice_minutes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isCompleted: row.is_completed === 1,
    notificationId: row.notification_id ?? null,
  };
}

export class ReminderRepository {
  constructor(
    private readonly database: SQLiteDatabase,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  async createReminder(input: CreateReminderInput): Promise<Reminder> {
    const fields = normalizeCreateReminderInput(input);
    const timestamp = this.now();

    try {
      const result = await this.database.runAsync(
        `INSERT INTO reminders (
          task, due_date, due_time, advance_notice_minutes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?);`,
        fields.task,
        fields.dueDate,
        fields.dueTime,
        fields.advanceNoticeMinutes,
        timestamp,
        timestamp,
      );
      const row = await this.database.getFirstAsync<ReminderRow>(
        `SELECT ${SELECT_COLUMNS} FROM reminders WHERE id = ?;`,
        result.lastInsertRowId,
      );

      if (!row) throw new Error("Inserted reminder could not be read back.");
      return toReminder(row);
    } catch (cause) {
      throw new ReminderPersistenceError("create", cause);
    }
  }

  async getReminder(id: number): Promise<Reminder | null> {
    validateReminderId(id);

    try {
      const row = await this.database.getFirstAsync<ReminderRow>(
        `SELECT ${SELECT_COLUMNS} FROM reminders WHERE id = ?;`,
        id,
      );
      return row ? toReminder(row) : null;
    } catch (cause) {
      throw new ReminderPersistenceError("read", cause);
    }
  }

  async listReminders(): Promise<Reminder[]> {
    try {
      const rows = await this.database.getAllAsync<ReminderRow>(
        `SELECT ${SELECT_COLUMNS} FROM reminders
         ORDER BY due_date ASC, due_time ASC, id ASC;`,
      );
      return rows.map(toReminder);
    } catch (cause) {
      throw new ReminderPersistenceError("list", cause);
    }
  }

  async updateReminder(id: number, input: ReminderUpdate): Promise<Reminder | null> {
    validateReminderId(id);
    const fields = normalizeReminderUpdate(input);

    try {
      const current = await this.database.getFirstAsync<ReminderRow>(
        `SELECT ${SELECT_COLUMNS} FROM reminders WHERE id = ?;`,
        id,
      );
      if (!current) return null;

      const columnNames: Record<keyof ReminderFields, string> = {
        task: "task",
        dueDate: "due_date",
        dueTime: "due_time",
        advanceNoticeMinutes: "advance_notice_minutes",
      };
      const entries = Object.entries(fields) as [keyof ReminderFields, string | number][];
      const assignments = entries.map(([field]) => `${columnNames[field]} = ?`);
      const values = entries.map(([, value]) => value);
      const timestamp = this.now();

      const result = await this.database.runAsync(
        `UPDATE reminders SET ${assignments.join(", ")}, updated_at = ? WHERE id = ?;`,
        ...values,
        timestamp,
        id,
      );
      if (result.changes === 0) return null;

      const updated = await this.database.getFirstAsync<ReminderRow>(
        `SELECT ${SELECT_COLUMNS} FROM reminders WHERE id = ?;`,
        id,
      );
      if (!updated) throw new Error("Updated reminder could not be read back.");
      return toReminder(updated);
    } catch (cause) {
      throw new ReminderPersistenceError("update", cause);
    }
  }

  async deleteReminder(id: number): Promise<boolean> {
    validateReminderId(id);

    try {
      const result = await this.database.runAsync("DELETE FROM reminders WHERE id = ?;", id);
      return result.changes > 0;
    } catch (cause) {
      throw new ReminderPersistenceError("delete", cause);
    }
  }

  async setNotificationId(id: number, notificationId: string | null): Promise<boolean> {
    validateReminderId(id);
    try {
      const result = await this.database.runAsync(
        "UPDATE reminders SET notification_id = ? WHERE id = ?;",
        notificationId,
        id,
      );
      return result.changes > 0;
    } catch (cause) {
      throw new ReminderPersistenceError("update", cause);
    }
  }

  async completeReminder(id: number): Promise<boolean> {
    validateReminderId(id);
    try {
      const result = await this.database.runAsync(
        "UPDATE reminders SET is_completed = 1, notification_id = NULL WHERE id = ?;",
        id,
      );
      return result.changes > 0;
    } catch (cause) {
      throw new ReminderPersistenceError("update", cause);
    }
  }
}
