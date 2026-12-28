import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { openReminderRepository } from "../data/reminders/database";
import type { ReminderRepository } from "../data/reminders/repository";
import type { Reminder } from "../data/reminders/model";
import { ReminderNotificationService, type ReminderScheduleResult } from "../data/reminders/notifications";
import {
  createReminderForm,
  reminderFormToFields,
  reminderToForm,
  type ReminderFormValues,
} from "../utils/reminderForm";

export default function Index() {
  const repositoryRef = useRef<ReminderRepository | null>(null);
  const notificationsRef = useRef<ReminderNotificationService | null>(null);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [form, setForm] = useState<ReminderFormValues>(() => createReminderForm());
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [notificationNotice, setNotificationNotice] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function initialize() {
      try {
        const repository = await openReminderRepository();
        const notificationService = new ReminderNotificationService(repository);
        const savedReminders = await repository.listReminders();
        if (!isMounted) return;

        repositoryRef.current = repository;
        notificationsRef.current = notificationService;
        setReminders(savedReminders);
        setIsReady(true);
        try {
          const results = await notificationService.reconcile();
          if (isMounted && results.includes("permission-denied")) {
            setNotificationNotice("Notifications are disabled. Allow them in Android settings to receive reminder alerts.");
          }
        } catch {
          if (isMounted) setNotificationNotice("Some reminder notifications could not be restored. They will be retried next time the app opens.");
        }
      } catch (error) {
        if (!isMounted) return;
        setLoadError(error instanceof Error ? error.message : "Unable to open reminders.");
      }
    }

    void initialize();
    return () => {
      isMounted = false;
    };
  }, []);

  function updateForm(field: keyof ReminderFormValues, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setFormError(null);
  }

  function resetForm() {
    setForm(createReminderForm());
    setEditingId(null);
    setFormError(null);
    setConfirmingDeleteId(null);
  }

  function editReminder(reminder: Reminder) {
    setForm(reminderToForm(reminder));
    setEditingId(reminder.id);
    setConfirmingDeleteId(null);
    setFormError(null);
  }

  async function saveReminder() {
    const repository = repositoryRef.current;
    const notificationService = notificationsRef.current;
    if (!repository || !notificationService) {
      setFormError("The local reminder database is not ready.");
      return;
    }

    let fields;
    try {
      fields = reminderFormToFields(form);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Check the reminder fields.");
      return;
    }

    setIsBusy(true);
    setFormError(null);
    setNotificationNotice(null);
    try {
      let savedReminder: Reminder;
      if (editingId === null) {
        savedReminder = await repository.createReminder(fields);
      } else {
        const updated = await repository.updateReminder(editingId, fields);
        if (!updated) {
          setFormError("This reminder no longer exists. Refresh the list and try again.");
          return;
        }
        savedReminder = updated;
      }

      let scheduleResult: ReminderScheduleResult | null = null;
      try {
        scheduleResult = await notificationService.scheduleReminder(savedReminder);
      } catch {
        setNotificationNotice("Reminder saved locally, but its notification could not be scheduled.");
      }
      if (scheduleResult === "advance-time-passed") {
        setNotificationNotice("Reminder saved, but its advance-notice time has passed. No notification was scheduled.");
      } else if (scheduleResult === "permission-denied") {
        setNotificationNotice("Reminder saved locally. Allow notifications in Android settings to receive its alert.");
      } else if (scheduleResult === "completed") {
        setNotificationNotice("Reminder saved as completed. No notification was scheduled.");
      }
      setReminders(await repository.listReminders());
      resetForm();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Unable to save this reminder.");
    } finally {
      setIsBusy(false);
    }
  }

  async function confirmDelete(reminderId: number) {
    const repository = repositoryRef.current;
    const notificationService = notificationsRef.current;
    if (!repository || !notificationService) {
      setLoadError("The local reminder database is not ready.");
      return;
    }

    setIsBusy(true);
    setLoadError(null);
    try {
      const reminder = await repository.getReminder(reminderId);
      if (reminder) await notificationService.deleteReminder(reminder);
      setReminders(await repository.listReminders());
      if (editingId === reminderId) resetForm();
      setConfirmingDeleteId(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to delete this reminder.");
    } finally {
      setIsBusy(false);
    }
  }

  async function completeReminder(reminder: Reminder) {
    const repository = repositoryRef.current;
    const notificationService = notificationsRef.current;
    if (!repository || !notificationService) return;
    setIsBusy(true);
    try {
      await notificationService.completeReminder(reminder);
      setReminders(await repository.listReminders());
    } catch {
      setLoadError("Unable to complete this reminder and cancel its notification.");
    } finally {
      setIsBusy(false);
    }
  }

  async function snoozeReminder(reminder: Reminder) {
    const notificationService = notificationsRef.current;
    if (!notificationService) return;
    setIsBusy(true);
    setNotificationNotice(null);
    try {
      const result = await notificationService.snooze(reminder);
      if (result === "permission-denied") {
        setNotificationNotice("Snooze is unavailable until notifications are allowed in Android settings.");
      } else {
        setNotificationNotice("Reminder snoozed for 2 minutes.");
      }
      const repository = repositoryRef.current;
      if (repository) setReminders(await repository.listReminders());
    } catch {
      setNotificationNotice("Unable to snooze this reminder.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.heading}>ReminderApp</Text>
      <Text style={styles.subheading}>Your reminders stay on this device.</Text>

      {loadError ? <Text accessibilityRole="alert" style={styles.error}>{loadError}</Text> : null}
      {notificationNotice ? <Text accessibilityRole="alert" style={styles.notice}>{notificationNotice}</Text> : null}

      <View style={styles.card}>
        <Text style={styles.sectionHeading}>{editingId === null ? "New reminder" : "Edit reminder"}</Text>

        <Text style={styles.label}>Task</Text>
        <TextInput
          accessibilityLabel="Task"
          autoCapitalize="sentences"
          editable={isReady && !isBusy}
          onChangeText={(value) => updateForm("task", value)}
          placeholder="What do you need to remember?"
          style={styles.input}
          value={form.task}
        />

        <Text style={styles.label}>Date (YYYY-MM-DD)</Text>
        <TextInput
          accessibilityLabel="Date (YYYY-MM-DD)"
          editable={isReady && !isBusy}
          maxLength={10}
          onChangeText={(value) => updateForm("dueDate", value)}
          placeholder="2026-12-31"
          style={styles.input}
          value={form.dueDate}
        />

        <Text style={styles.label}>Time (24-hour HH:mm)</Text>
        <TextInput
          accessibilityLabel="Time (24-hour HH:mm)"
          editable={isReady && !isBusy}
          maxLength={5}
          onChangeText={(value) => updateForm("dueTime", value)}
          placeholder="09:30"
          style={styles.input}
          value={form.dueTime}
        />

        <Text style={styles.label}>Advance notice (minutes)</Text>
        <TextInput
          accessibilityLabel="Advance notice (minutes)"
          editable={isReady && !isBusy}
          keyboardType="number-pad"
          onChangeText={(value) => updateForm("advanceNoticeMinutes", value)}
          placeholder="5"
          style={styles.input}
          value={form.advanceNoticeMinutes}
        />

        {formError ? <Text accessibilityRole="alert" style={styles.error}>{formError}</Text> : null}

        <Pressable
          accessibilityRole="button"
          disabled={!isReady || isBusy}
          onPress={saveReminder}
          style={[styles.primaryButton, (!isReady || isBusy) && styles.disabledButton]}
        >
          <Text style={styles.primaryButtonText}>
            {isBusy ? "Saving…" : editingId === null ? "Create reminder" : "Save changes"}
          </Text>
        </Pressable>
        {editingId !== null ? (
          <Pressable accessibilityRole="button" disabled={isBusy} onPress={resetForm} style={styles.textButton}>
            <Text style={styles.textButtonText}>Cancel edit</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.listSection}>
        <Text style={styles.sectionHeading}>Reminders</Text>
        {!isReady ? <Text>Loading local reminders…</Text> : null}
        {isReady && reminders.length === 0 ? <Text>No reminders yet.</Text> : null}
        {reminders.map((reminder) => (
          <View key={reminder.id} style={styles.reminderCard}>
            <Text style={styles.reminderTask}>{reminder.task}</Text>
            <Text style={styles.reminderDetails}>
              {reminder.dueDate} at {reminder.dueTime} · {reminder.advanceNoticeMinutes} min early
            </Text>
            {reminder.isCompleted ? <Text style={styles.reminderDetails}>Completed</Text> : null}
            {confirmingDeleteId === reminder.id ? (
              <View style={styles.actionRow}>
                <Text>Delete this reminder?</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Confirm delete ${reminder.task}`}
                  disabled={isBusy}
                  onPress={() => confirmDelete(reminder.id)}
                  style={styles.deleteButton}
                >
                  <Text style={styles.deleteButtonText}>Confirm delete</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setConfirmingDeleteId(null)}
                  style={styles.textButton}
                >
                  <Text style={styles.textButtonText}>Keep reminder</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.actionRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${reminder.task}`}
                  disabled={isBusy}
                  onPress={() => editReminder(reminder)}
                  style={styles.textButton}
                >
                  <Text style={styles.textButtonText}>Edit</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${reminder.task}`}
                  disabled={isBusy}
                  onPress={() => setConfirmingDeleteId(reminder.id)}
                  style={styles.textButton}
                >
                  <Text style={styles.deleteText}>Delete</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Snooze ${reminder.task} for 2 minutes`}
                  disabled={isBusy || reminder.isCompleted}
                  onPress={() => snoozeReminder(reminder)}
                  style={styles.textButton}
                >
                  <Text style={styles.textButtonText}>Snooze 2 min</Text>
                </Pressable>
                {!reminder.isCompleted ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Complete ${reminder.task}`}
                    disabled={isBusy}
                    onPress={() => completeReminder(reminder)}
                    style={styles.textButton}
                  >
                    <Text style={styles.textButtonText}>Complete</Text>
                  </Pressable>
                ) : null}
              </View>
            )}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    gap: 16,
    padding: 20,
  },
  heading: {
    fontSize: 28,
    fontWeight: "700",
    marginTop: 12,
  },
  subheading: {
    color: "#555",
  },
  card: {
    backgroundColor: "#fff",
    borderColor: "#ddd",
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 16,
  },
  sectionHeading: {
    fontSize: 20,
    fontWeight: "700",
  },
  label: {
    fontWeight: "600",
    marginTop: 4,
  },
  input: {
    borderColor: "#aaa",
    borderRadius: 8,
    borderWidth: 1,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: "#1769aa",
    borderRadius: 8,
    marginTop: 8,
    padding: 14,
  },
  disabledButton: {
    opacity: 0.55,
  },
  primaryButtonText: {
    color: "#fff",
    fontWeight: "700",
  },
  textButton: {
    alignItems: "center",
    padding: 8,
  },
  textButtonText: {
    color: "#1769aa",
    fontWeight: "600",
  },
  error: {
    color: "#a61b1b",
  },
  notice: {
    color: "#6b4d00",
  },
  listSection: {
    gap: 10,
    paddingBottom: 32,
  },
  reminderCard: {
    borderBottomColor: "#ddd",
    borderBottomWidth: 1,
    gap: 6,
    paddingVertical: 12,
  },
  reminderTask: {
    fontSize: 17,
    fontWeight: "600",
  },
  reminderDetails: {
    color: "#555",
  },
  actionRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    flexWrap: "wrap",
  },
  deleteText: {
    color: "#a61b1b",
    fontWeight: "600",
  },
  deleteButton: {
    backgroundColor: "#a61b1b",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  deleteButtonText: {
    color: "#fff",
    fontWeight: "600",
  },
});
