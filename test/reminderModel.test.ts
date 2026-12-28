import { describe, expect, it } from "@jest/globals";
import {
  DEFAULT_ADVANCE_NOTICE_MINUTES,
  type CreateReminderInput,
  ReminderValidationError,
  normalizeCreateReminderInput,
  normalizeReminderUpdate,
} from "../src/data/reminders/model";

const validReminder = {
  task: "  Call the clinic  ",
  dueDate: "2028-02-29",
  dueTime: "09:30",
};

describe("reminder input validation", () => {
  it("trims the task and defaults advance notice to five minutes", () => {
    expect(normalizeCreateReminderInput(validReminder)).toEqual({
      task: "Call the clinic",
      dueDate: "2028-02-29",
      dueTime: "09:30",
      advanceNoticeMinutes: DEFAULT_ADVANCE_NOTICE_MINUTES,
    });
  });

  it("accepts a user-selected advance notice", () => {
    expect(
      normalizeCreateReminderInput({ ...validReminder, advanceNoticeMinutes: 15 }).advanceNoticeMinutes,
    ).toBe(15);
  });

  const invalidInputs: CreateReminderInput[] = [
    { ...validReminder, task: "   " },
    { ...validReminder, dueDate: "2027-02-29" },
    { ...validReminder, dueTime: "24:00" },
    { ...validReminder, advanceNoticeMinutes: -1 },
    { ...validReminder, advanceNoticeMinutes: 1.5 },
  ];

  it.each(invalidInputs)("rejects an invalid reminder field", (input) => {
    expect(() => normalizeCreateReminderInput(input)).toThrow(ReminderValidationError);
  });

  it("validates partial updates and rejects an empty update", () => {
    expect(normalizeReminderUpdate({ task: "  Pick up package " })).toEqual({
      task: "Pick up package",
    });
    expect(() => normalizeReminderUpdate({})).toThrow(ReminderValidationError);
  });
});
