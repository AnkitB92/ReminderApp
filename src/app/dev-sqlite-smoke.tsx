import { useState } from "react";
import { Link } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { openReminderRepository } from "../data/reminders/database";
import type { Reminder } from "../data/reminders/model";

const SMOKE_PREFIX = "[DEV SQLITE SMOKE]";
const PERSISTENCE_TASK = `${SMOKE_PREFIX} keep for restart check`;
const SMOKE_DATE = "2099-12-31";
const INITIAL_TIME = "10:15";
const UPDATED_TIME = "10:30";

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function matchesReminder(reminder: Reminder, expected: Partial<Reminder>): boolean {
  return Object.entries(expected).every(([key, value]) => reminder[key as keyof Reminder] === value);
}

export default function DevSqliteSmokeScreen() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Run the CRUD test first. Then force-stop and reopen the app before checking persistence.");

  async function runCrudAndPrepareRestartCheck() {
    setBusy(true);
    setStatus("Opening the actual local SQLite database…");

    try {
      const repository = await openReminderRepository();
      const previousMarkers = (await repository.listReminders()).filter(
        (reminder) => reminder.task === PERSISTENCE_TASK,
      );
      for (const reminder of previousMarkers) await repository.deleteReminder(reminder.id);

      const created = await repository.createReminder({
        task: `${SMOKE_PREFIX} CRUD temporary`,
        dueDate: SMOKE_DATE,
        dueTime: INITIAL_TIME,
      });
      const read = await repository.getReminder(created.id);
      if (
        !read ||
        !matchesReminder(read, {
          task: `${SMOKE_PREFIX} CRUD temporary`,
          dueTime: INITIAL_TIME,
          advanceNoticeMinutes: 5,
        })
      ) {
        throw new Error("Create/read check did not return the saved fields.");
      }

      const updated = await repository.updateReminder(created.id, {
        task: `${SMOKE_PREFIX} CRUD updated`,
        dueTime: UPDATED_TIME,
        advanceNoticeMinutes: 17,
      });
      const updatedRead = await repository.getReminder(created.id);
      if (
        !updated ||
        !updatedRead ||
        !matchesReminder(updatedRead, {
          task: `${SMOKE_PREFIX} CRUD updated`,
          dueTime: UPDATED_TIME,
          advanceNoticeMinutes: 17,
        })
      ) {
        throw new Error("Update/read check did not return the changed fields.");
      }

      const deleted = await repository.deleteReminder(created.id);
      const afterDelete = await repository.getReminder(created.id);
      if (!deleted || afterDelete !== null) {
        throw new Error("Delete check did not remove the reminder.");
      }

      const persistenceReminder = await repository.createReminder({
        task: PERSISTENCE_TASK,
        dueDate: SMOKE_DATE,
        dueTime: "11:45",
        advanceNoticeMinutes: 23,
      });
      setStatus(
        `PASS: actual SQLite opened. Create/read, update/read, and delete/absence checks passed.\n\n` +
          `Created restart marker id ${persistenceReminder.id}. Force-stop and reopen the app, open this screen, ` +
          `then press “Check after restart”.`,
      );
    } catch (error) {
      setStatus(`FAIL: ${describeError(error)}`);
    } finally {
      setBusy(false);
    }
  }

  async function verifyRestartPersistence() {
    setBusy(true);
    setStatus("Reopening the actual local SQLite database and searching for the restart marker…");

    try {
      const repository = await openReminderRepository();
      const persisted = (await repository.listReminders()).find(
        (reminder) => reminder.task === PERSISTENCE_TASK,
      );
      if (
        !persisted ||
        !matchesReminder(persisted, {
          dueDate: SMOKE_DATE,
          dueTime: "11:45",
          advanceNoticeMinutes: 23,
        })
      ) {
        throw new Error("Restart marker is missing or its saved values changed.");
      }

      setStatus(
        `PASS: restart marker id ${persisted.id} was read from SQLite after reopening the app. ` +
          `Saved values match: ${persisted.dueDate} at ${persisted.dueTime}, ` +
          `${persisted.advanceNoticeMinutes} minutes early.`,
      );
    } catch (error) {
      setStatus(`FAIL: ${describeError(error)}`);
    } finally {
      setBusy(false);
    }
  }

  async function removeSmokeRecords() {
    setBusy(true);
    setStatus("Removing only records with the temporary smoke-test marker…");

    try {
      const repository = await openReminderRepository();
      const smokeRecords = (await repository.listReminders()).filter((reminder) =>
        reminder.task.startsWith(SMOKE_PREFIX),
      );
      for (const reminder of smokeRecords) await repository.deleteReminder(reminder.id);
      setStatus(`PASS: removed ${smokeRecords.length} temporary smoke-test record(s).`);
    } catch (error) {
      setStatus(`FAIL: ${describeError(error)}`);
    } finally {
      setBusy(false);
    }
  }

  if (!__DEV__) {
    return (
      <View style={styles.container}>
        <Text>This temporary SQLite check is available only in development.</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>Temporary SQLite device check</Text>
      <Text style={styles.instructions}>
        This screen uses the real local database. It creates temporary marked records and does not schedule notifications.
      </Text>

      <Pressable disabled={busy} onPress={runCrudAndPrepareRestartCheck} style={styles.button}>
        <Text style={styles.buttonText}>Run CRUD + prepare restart check</Text>
      </Pressable>
      <Pressable disabled={busy} onPress={verifyRestartPersistence} style={styles.button}>
        <Text style={styles.buttonText}>Check after restart</Text>
      </Pressable>
      <Pressable disabled={busy} onPress={removeSmokeRecords} style={styles.secondaryButton}>
        <Text style={styles.secondaryButtonText}>Remove smoke-test records</Text>
      </Pressable>

      <Text accessibilityLiveRegion="polite" style={styles.status}>
        {busy ? "Working…\n\n" : ""}
        {status}
      </Text>
      <Link href="/" style={styles.backLink}>
        Back to starter page
      </Link>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    gap: 16,
    justifyContent: "center",
    padding: 24,
  },
  heading: {
    fontSize: 24,
    fontWeight: "700",
  },
  instructions: {
    lineHeight: 22,
  },
  button: {
    alignItems: "center",
    backgroundColor: "#1769aa",
    borderRadius: 8,
    padding: 14,
  },
  buttonText: {
    color: "#fff",
    fontWeight: "600",
  },
  secondaryButton: {
    alignItems: "center",
    borderColor: "#1769aa",
    borderRadius: 8,
    borderWidth: 1,
    padding: 14,
  },
  secondaryButtonText: {
    color: "#1769aa",
    fontWeight: "600",
  },
  status: {
    lineHeight: 22,
  },
  backLink: {
    color: "#1769aa",
  },
});
