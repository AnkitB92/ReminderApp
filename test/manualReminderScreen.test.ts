import { createElement } from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import type { CreateReminderInput, Reminder, ReminderUpdate } from "../src/data/reminders/model";
import type { ReminderRepository as ReminderRepositoryApi } from "../src/data/reminders/repository";
import { openReminderRepository } from "../src/data/reminders/database";
import Index from "../src/app/index";

jest.mock("../src/data/reminders/database", () => ({
  openReminderRepository: jest.fn(),
}));
jest.mock("../src/data/reminders/notifications", () => ({
  ReminderNotificationService: jest.fn().mockImplementation(() => ({
    reconcile: jest.fn(() => Promise.resolve([])),
    scheduleReminder: jest.fn(() => Promise.resolve("scheduled")),
    deleteReminder: jest.fn(() => Promise.resolve(true)),
    completeReminder: jest.fn(() => Promise.resolve(true)),
    snooze: jest.fn(() => Promise.resolve("scheduled")),
  })),
}));

const reminder: Reminder = {
  id: 3,
  task: "Call the clinic",
  dueDate: "2028-02-29",
  dueTime: "09:30",
  advanceNoticeMinutes: 5,
  createdAt: "2028-01-01T10:00:00.000Z",
  updatedAt: "2028-01-01T10:00:00.000Z",
  isCompleted: false,
  notificationId: null,
};

describe("manual reminder screen", () => {
  const mockRepository = {
    listReminders: jest.fn<() => Promise<Reminder[]>>(),
    createReminder: jest.fn<(input: CreateReminderInput) => Promise<Reminder>>(),
    updateReminder: jest.fn<(id: number, input: ReminderUpdate) => Promise<Reminder | null>>(),
    deleteReminder: jest.fn<(id: number) => Promise<boolean>>(),
    getReminder: jest.fn<(id: number) => Promise<Reminder | null>>(),
  };
  const repository = mockRepository as unknown as ReminderRepositoryApi;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRepository.listReminders.mockResolvedValue([]);
    mockRepository.createReminder.mockResolvedValue(reminder);
    mockRepository.updateReminder.mockResolvedValue({ ...reminder, task: "Call the clinic tomorrow" });
    mockRepository.deleteReminder.mockResolvedValue(true);
    mockRepository.getReminder.mockResolvedValue(reminder);
    jest.mocked(openReminderRepository).mockResolvedValue(repository);
  });

  it("lists reminders loaded from the local repository", async () => {
    mockRepository.listReminders.mockResolvedValue([reminder]);
    const screen = await render(createElement(Index));

    expect(await screen.findByText("Call the clinic")).toBeTruthy();
    expect(screen.getByText("2028-02-29 at 09:30 · 5 min early")).toBeTruthy();
  });

  it("creates a reminder with today's date and the default advance notice", async () => {
    mockRepository.listReminders.mockResolvedValueOnce([]).mockResolvedValue([reminder]);
    const screen = await render(createElement(Index));
    await screen.findByText("No reminders yet.");

    const dateInput = screen.getByLabelText("Date (YYYY-MM-DD)");
    const today = dateInput.props.value;
    await fireEvent.changeText(screen.getByLabelText("Task"), "Take medication");
    await fireEvent.changeText(screen.getByLabelText("Time (24-hour HH:mm)"), "08:15");
    await fireEvent.press(screen.getByText("Create reminder"));

    await waitFor(() => {
      expect(mockRepository.createReminder).toHaveBeenCalledWith({
        task: "Take medication",
        dueDate: today,
        dueTime: "08:15",
        advanceNoticeMinutes: 5,
      });
    });
    expect(await screen.findByText("Call the clinic")).toBeTruthy();
  });

  it("validates missing time before creating a reminder", async () => {
    const screen = await render(createElement(Index));
    await screen.findByText("No reminders yet.");
    await fireEvent.changeText(screen.getByLabelText("Task"), "Take medication");
    await fireEvent.press(screen.getByText("Create reminder"));

    expect(await screen.findByText("Time must use 24-hour HH:mm format.")).toBeTruthy();
    expect(mockRepository.createReminder).not.toHaveBeenCalled();
  });

  it("rejects an impossible calendar date before creating a reminder", async () => {
    const screen = await render(createElement(Index));
    await screen.findByText("No reminders yet.");
    await fireEvent.changeText(screen.getByLabelText("Task"), "Take medication");
    await fireEvent.changeText(screen.getByLabelText("Date (YYYY-MM-DD)"), "2028-02-30");
    await fireEvent.changeText(screen.getByLabelText("Time (24-hour HH:mm)"), "08:15");
    await fireEvent.press(screen.getByText("Create reminder"));

    expect(await screen.findByText("Date must be a real calendar date.")).toBeTruthy();
    expect(mockRepository.createReminder).not.toHaveBeenCalled();
  });

  it("edits a listed reminder and saves the changed values", async () => {
    mockRepository.listReminders.mockResolvedValueOnce([reminder]).mockResolvedValue([
      { ...reminder, task: "Call the clinic tomorrow", dueTime: "10:00" },
    ]);
    const screen = await render(createElement(Index));
    await screen.findByText("Call the clinic");

    await fireEvent.press(screen.getByLabelText("Edit Call the clinic"));
    await fireEvent.changeText(screen.getByLabelText("Task"), "Call the clinic tomorrow");
    await fireEvent.changeText(screen.getByLabelText("Time (24-hour HH:mm)"), "10:00");
    await fireEvent.changeText(screen.getByLabelText("Advance notice (minutes)"), "15");
    await fireEvent.press(screen.getByText("Save changes"));

    await waitFor(() => {
      expect(mockRepository.updateReminder).toHaveBeenCalledWith(3, {
        task: "Call the clinic tomorrow",
        dueDate: "2028-02-29",
        dueTime: "10:00",
        advanceNoticeMinutes: 15,
      });
    });
    expect(await screen.findByText("Call the clinic tomorrow")).toBeTruthy();
  });

  it("requires confirmation before deleting a reminder", async () => {
    mockRepository.listReminders.mockResolvedValueOnce([reminder]).mockResolvedValue([]);
    const screen = await render(createElement(Index));
    await screen.findByText("Call the clinic");

    await fireEvent.press(screen.getByLabelText("Delete Call the clinic"));
    await fireEvent.press(screen.getByLabelText("Confirm delete Call the clinic"));

    await waitFor(() => expect(mockRepository.getReminder).toHaveBeenCalledWith(3));
    expect(await screen.findByText("No reminders yet.")).toBeTruthy();
  });
});
