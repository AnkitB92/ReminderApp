import { describe, expect, it, jest } from "@jest/globals";
import type { SQLiteDatabase } from "expo-sqlite";
import { ReminderRepository } from "../src/data/reminders/repository";

const row = {
  id: 7,
  task: "Call the clinic",
  due_date: "2028-02-29",
  due_time: "09:30",
  advance_notice_minutes: 5,
  is_completed: 0,
  notification_id: null,
  created_at: "2028-01-01T10:00:00.000Z",
  updated_at: "2028-01-01T10:00:00.000Z",
};

function makeDatabase() {
  return {
    runAsync: jest.fn<(...args: unknown[]) => Promise<{ lastInsertRowId: number; changes: number }>>(),
    getFirstAsync: jest.fn<(...args: unknown[]) => Promise<unknown | null>>(),
    getAllAsync: jest.fn<(...args: unknown[]) => Promise<unknown[]>>(),
  } as unknown as SQLiteDatabase;
}

function mockRunAsync(database: SQLiteDatabase) {
  return database.runAsync as jest.MockedFunction<
    (...args: unknown[]) => Promise<{ lastInsertRowId: number; changes: number }>
  >;
}

function mockGetFirstAsync(database: SQLiteDatabase) {
  return database.getFirstAsync as jest.MockedFunction<(...args: unknown[]) => Promise<unknown | null>>;
}

function mockGetAllAsync(database: SQLiteDatabase) {
  return database.getAllAsync as jest.MockedFunction<(...args: unknown[]) => Promise<unknown[]>>;
}

describe("ReminderRepository", () => {
  it("creates and reads back a normalized reminder", async () => {
    const database = makeDatabase();
    const repository = new ReminderRepository(database, () => "2028-01-01T10:00:00.000Z");
    mockRunAsync(database).mockResolvedValue({ lastInsertRowId: 7, changes: 1 });
    mockGetFirstAsync(database).mockResolvedValue(row);

    await expect(
      repository.createReminder({ task: " Call the clinic ", dueDate: "2028-02-29", dueTime: "09:30" }),
    ).resolves.toEqual({
      id: 7,
      task: "Call the clinic",
      dueDate: "2028-02-29",
      dueTime: "09:30",
      advanceNoticeMinutes: 5,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      isCompleted: false,
      notificationId: null,
    });
    expect(database.runAsync).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO reminders"),
      "Call the clinic",
      "2028-02-29",
      "09:30",
      5,
      "2028-01-01T10:00:00.000Z",
      "2028-01-01T10:00:00.000Z",
    );
  });

  it("lists reminders and reads a reminder by id", async () => {
    const database = makeDatabase();
    const repository = new ReminderRepository(database);
    mockGetAllAsync(database).mockResolvedValue([row]);
    mockGetFirstAsync(database).mockResolvedValue(row);

    await expect(repository.listReminders()).resolves.toHaveLength(1);
    await expect(repository.getReminder(7)).resolves.toMatchObject({
      id: 7,
      dueDate: "2028-02-29",
      dueTime: "09:30",
    });
    await expect(repository.getReminder(0)).rejects.toThrow("positive integer");
  });

  it("updates supplied fields and returns null for an absent reminder", async () => {
    const database = makeDatabase();
    const repository = new ReminderRepository(database, () => "2028-01-02T10:00:00.000Z");
    mockGetFirstAsync(database)
      .mockResolvedValueOnce(row)
      .mockResolvedValueOnce({ ...row, task: "Visit the clinic", updated_at: "2028-01-02T10:00:00.000Z" })
      .mockResolvedValueOnce(null);
    mockRunAsync(database).mockResolvedValue({ lastInsertRowId: 7, changes: 1 });

    await expect(repository.updateReminder(7, { task: "Visit the clinic" })).resolves.toMatchObject({
      task: "Visit the clinic",
      updatedAt: "2028-01-02T10:00:00.000Z",
    });
    await expect(repository.updateReminder(8, { task: "Missing" })).resolves.toBeNull();
  });

  it("deletes reminders and reports when no row was removed", async () => {
    const database = makeDatabase();
    const repository = new ReminderRepository(database);
    mockRunAsync(database)
      .mockResolvedValueOnce({ lastInsertRowId: 0, changes: 1 })
      .mockResolvedValueOnce({ lastInsertRowId: 0, changes: 0 });

    await expect(repository.deleteReminder(7)).resolves.toBe(true);
    await expect(repository.deleteReminder(7)).resolves.toBe(false);
  });

  it("wraps database failures with the operation that failed", async () => {
    const database = makeDatabase();
    const repository = new ReminderRepository(database);
    const storageFailure = new Error("disk unavailable");
    mockRunAsync(database).mockRejectedValue(storageFailure);

    await expect(
      repository.createReminder({ task: "Call", dueDate: "2028-02-29", dueTime: "09:30" }),
    ).rejects.toMatchObject({
      name: "ReminderPersistenceError",
      operation: "create",
      cause: storageFailure,
    });
  });
});
