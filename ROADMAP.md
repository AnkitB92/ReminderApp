# Implementation roadmap

For each milestone, keep its status, implementation notes and test evidence current. Complete and verify a milestone before starting the next.

## Milestone 0 — Project foundation

- Verify Expo setup, dependencies and Android compatibility.
- Establish a clean, maintainable project structure.
- Confirm the app runs.
- **Status:** In progress — verification incomplete
- **Implementation notes:** Declared versions are Expo `~58.1.5` (installed `58.1.5`), React Native `0.88.2`, and TypeScript `~6.0.3` (installed `6.0.3`). `package-lock.json` v3 matches the declared dependency ranges. `npx expo install --check` reported dependencies up to date using the local SDK 58 map, but could not reach the remote version service, so compatibility validation was offline and limited. Expo config resolves with SDK `58.0.0`, Android/iOS/web platforms, and the `expo-router` plugin. Routes present: `src/app/_layout.tsx` and `src/app/index.tsx`; package entry is `expo-router/entry`. Available scripts: `start`, `reset-project`, `android`, `ios`, `web`, and `lint`. No application functionality or dependencies were added.
- **Test evidence:** `npx tsc --noEmit` passed. `npm run lint` could not run because ESLint and `eslint-config-expo` are absent; Expo's lint command attempted an automatic install, which was stopped, and its incidental `package.json` change was reverted (lockfile unchanged). `CI=1 npm run start -- --offline` stayed at “Starting project” without serving the Metro status endpoint, so app startup is not verified. Android execution is unavailable in this environment: `adb`, `emulator` and Java are absent, and no generated `android/` directory exists. Physical-device verification remains required.

## Milestone 1 — Reminder data and persistence

- Define reminder data model.
- Implement local database and CRUD operations.
- Add focused tests.
- **Status:** Not started
- **Implementation notes:** None yet.
- **Test evidence:** Pending.

## Milestone 2 — Manual reminder creation

- Create, edit, delete and list reminders.
- Validate date and time handling.
- Add tests.
- **Status:** Not started
- **Implementation notes:** None yet.
- **Test evidence:** Pending.

## Milestone 3 — Notification engine

- Schedule notifications with configurable advance notice.
- Implement snooze, cancellation and rescheduling.
- Handle permissions, app restarts and Android limitations.
- Test on a physical Android device.
- **Status:** Not started
- **Implementation notes:** None yet.
- **Test evidence:** Pending.

## Milestone 4 — Voice input

- Integrate a compatible speech-to-text solution.
- Verify actual offline capability and Android compatibility.
- Avoid storing audio unnecessarily.
- **Status:** Not started
- **Implementation notes:** None yet.
- **Test evidence:** Pending.

## Milestone 5 — Reminder interpretation and confirmation

- Extract task, date, time and advance notice.
- Handle ambiguous input.
- Show an editable confirmation screen.
- Schedule only after confirmation.
- **Status:** Not started
- **Implementation notes:** None yet.
- **Test evidence:** Pending.

## Milestone 6 — Backup and restore

- Export versioned JSON backups.
- Support user-selected save and restore locations.
- Validate imports and handle errors safely.
- **Status:** Not started
- **Implementation notes:** None yet.
- **Test evidence:** Pending.

## Milestone 7 — Final integration and release readiness

- Test complete workflows.
- Review compatibility, regressions and known limitations.
- Prepare the README and release instructions.
- **Status:** Not started
- **Implementation notes:** None yet.
- **Test evidence:** Pending.
