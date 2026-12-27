# ReminderApp

ReminderApp is an Android-first, local-first voice reminder app built with Expo, React Native and TypeScript. It has no separate backend server, accounts, cloud sync or mandatory internet connection.

## Product requirements

- Support manual and voice-based reminder creation. Convert speech to text and extract the task, date and time.
- Show voice-created reminder details for user confirmation before scheduling. Use today when the date is omitted; ask the user to clarify a missing or ambiguous time.
- Schedule one notification per reminder, defaulting to 5 minutes early. Let users customize advance notice. Support a two-minute snooze.
- Persist reminders locally. Export and restore JSON backups through Android's file picker.

## Development rules

- Prioritize Android, mobile-first usability, performance and cross-platform compatibility. Verify Expo and React Native APIs against the documentation for the installed Expo SDK before using them; do not guess API names or package versions.
- Keep the project structure maintainable, use Expo Router for navigation, and keep non-route code outside `src/app/`.
- Do not add dependencies or features outside the approved product scope without a clear need. Do not add a backend, accounts or cloud sync.
- Put all tests in `test/`. Add focused tests for each milestone and test Android-specific behavior on a physical device where required.
- Complete and verify each milestone before moving to the next. Record status, implementation notes and test evidence in `ROADMAP.md`.
- Never claim untested functionality works. State what was and was not verified, including relevant Android or offline limitations.

## Project commands

This repository uses npm (`package-lock.json`, no `bun.lock`). Use Expo-compatible dependency installation (`npx expo install`) if a future approved task requires a dependency. Available scripts include:

```bash
npm run start
npm run android
npm run lint
npx tsc --noEmit
```

Do not hand-create or edit generated native `ios/` or `android/` projects. Configure native behavior through Expo app configuration and supported config plugins.

## Git workflow

- Work directly on the current development branch unless instructed otherwise.
- After completing each milestone, run its relevant tests and checks.
- Review `git diff` and `git status` before committing. Do not commit unrelated user changes.
- Commit completed, verified milestones with a clear conventional commit message, then push the commit to the configured GitHub remote.
- Never commit secrets, credentials, local environment files or generated build artifacts. Never force-push or rewrite shared history.
- If a milestone is incomplete, do not label it complete. A documentation or progress checkpoint may still be committed and pushed when clearly identified as incomplete.
- After each checkpoint, report the commit SHA, branch, push result and test evidence.
