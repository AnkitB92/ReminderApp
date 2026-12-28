import { describe, expect, it, jest } from "@jest/globals";
import type { SQLiteDatabase } from "expo-sqlite";

import { openReminderRepository, REMINDER_DATABASE_NAME, REMINDER_SCHEMA } from "../src/data/reminders/database";
import { ReminderPersistenceError, ReminderRepository } from "../src/data/reminders/repository";

describe("openReminderRepository", () => {
  it("opens the local database, applies the schema, and returns a repository", async () => {
    const database = {
      execAsync: jest.fn<(schema: string) => Promise<void>>().mockResolvedValue(undefined),
      closeAsync: jest.fn<() => Promise<void>>(),
    };
    const openDatabase = jest
      .fn<typeof import("expo-sqlite").openDatabaseAsync>()
      .mockResolvedValue(database as unknown as SQLiteDatabase);

    await expect(openReminderRepository(openDatabase)).resolves.toBeInstanceOf(ReminderRepository);
    expect(openDatabase).toHaveBeenCalledWith(REMINDER_DATABASE_NAME);
    expect(database.execAsync).toHaveBeenCalledWith(REMINDER_SCHEMA);
    expect(REMINDER_SCHEMA).toContain("CREATE TABLE IF NOT EXISTS reminders");
  });

  it("closes the database and wraps schema initialization failures", async () => {
    const failure = new Error("schema failed");
    const database = {
      execAsync: jest.fn<(schema: string) => Promise<void>>().mockRejectedValue(failure),
      closeAsync: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
    };
    const openDatabase = jest
      .fn<typeof import("expo-sqlite").openDatabaseAsync>()
      .mockResolvedValue(database as unknown as SQLiteDatabase);

    await expect(openReminderRepository(openDatabase)).rejects.toMatchObject({
      name: "ReminderPersistenceError",
      operation: "initialize",
      cause: failure,
    });
    expect(database.closeAsync).toHaveBeenCalledTimes(1);
  });
});
