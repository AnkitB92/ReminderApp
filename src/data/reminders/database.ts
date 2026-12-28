import * as SQLite from "expo-sqlite";
import { ReminderPersistenceError, ReminderRepository } from "./repository";

export const REMINDER_DATABASE_NAME = "reminderapp.db";

export const REMINDER_SCHEMA = `
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task TEXT NOT NULL CHECK (length(trim(task)) > 0),
    due_date TEXT NOT NULL,
    due_time TEXT NOT NULL,
    advance_notice_minutes INTEGER NOT NULL DEFAULT 5 CHECK (advance_notice_minutes >= 0),
    is_completed INTEGER NOT NULL DEFAULT 0 CHECK (is_completed IN (0, 1)),
    notification_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS reminders_due_at_idx
    ON reminders (due_date ASC, due_time ASC, id ASC);
`;

export async function openReminderRepository(
  openDatabase: typeof SQLite.openDatabaseAsync = SQLite.openDatabaseAsync,
): Promise<ReminderRepository> {
  let database: SQLite.SQLiteDatabase | undefined;

  try {
    database = await openDatabase(REMINDER_DATABASE_NAME);
    await database.execAsync(REMINDER_SCHEMA);
    const columns = await database.getAllAsync<{ name: string }>("PRAGMA table_info(reminders);");
    const columnNames = new Set(columns.map((column) => column.name));
    if (!columnNames.has("is_completed")) {
      await database.execAsync("ALTER TABLE reminders ADD COLUMN is_completed INTEGER NOT NULL DEFAULT 0;");
    }
    if (!columnNames.has("notification_id")) {
      await database.execAsync("ALTER TABLE reminders ADD COLUMN notification_id TEXT;");
    }
    return new ReminderRepository(database);
  } catch (cause) {
    if (database) {
      try {
        await database.closeAsync();
      } catch {
        // Preserve the original initialization failure.
      }
    }

    throw new ReminderPersistenceError("initialize", cause);
  }
}
