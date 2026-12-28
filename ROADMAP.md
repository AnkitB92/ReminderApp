# Implementation roadmap

For each milestone, keep its status, implementation notes and test evidence current. Complete and verify a milestone before starting the next.

## Milestone 0 — Project foundation

- Verify Expo setup, dependencies and Android compatibility.
- Establish a clean, maintainable project structure.
- Confirm the app runs.
- **Status:** Complete
- **Implementation notes:** Installed versions are Expo `58.1.5`, React Native `0.88.2`, TypeScript `6.0.3`, ESLint `9.39.5` and `eslint-config-expo` `58.0.4`; the Expo SDK 58 installer selected the lint package versions. `npm ls --depth=0` passes and `package-lock.json` records the added lint dependencies. `npx expo install --check` reported dependencies up to date from the local SDK 58 map; the remote version service was unavailable, so that check was offline. Expo config resolves with Android/iOS/web platforms and the Router plugin. Existing Router routes are `src/app/_layout.tsx` and `src/app/index.tsx`, with `expo-router/entry`. Expo's lint command generated the root flat ESLint config. The project remains a small Expo Router starter; no reminder features were added. The installer reported 3 moderate npm audit findings; no automatic audit fix was applied.
- **Test evidence — verified:** `npx tsc --noEmit` passed; `npm run lint` passed; `npm ls --depth=0` passed. With local socket access, `CI=1 EXPO_OFFLINE=1 npx expo start --localhost --port 8081` started Metro. `GET /status` returned HTTP 200 (`packager-status:running`), and the Android route bundle returned HTTP 200 (3,946,417 bytes); Metro logged `Android Bundled 4913ms src/app/index.tsx (643 modules)`.
- **Test evidence — failed/limited:** Starting Metro inside the restricted sandbox failed because Node could not bind localhost (`listen EPERM`); granting local socket access allowed it to start. Dependency compatibility's remote check was unavailable; the local SDK map passed.
- **Test evidence — physical Android:** Verified by the user on a Motorola Moto G60 running Android 12: the app launched and its single initial page rendered. Navigation testing was not applicable because the app currently has one page. Database behavior was not part of this milestone and has not been verified on Android.

## Milestone 1 — Reminder data and persistence

- Define reminder data model.
- Implement local database and CRUD operations.
- Add focused tests.
- **Status:** Complete
- **Implementation notes:** Added `expo-sqlite` `58.0.20`, matching the SDK 58 local module map and versioned documentation. Added `src/data/reminders/model.ts` with reminder fields, a 5-minute default advance notice, strict task/date/time/notice validation, and partial-update validation. Added a SQLite repository for create, read, list, update and delete, plus local database initialization and an indexed schema in `src/data/reminders/database.ts`. Added Expo Jest configuration and tests under `test/`. The existing single-page UI was not changed. Npm reported 24 audit findings after adding the Jest toolchain (20 moderate, 4 high); no automatic audit fixes were applied.
- **Test evidence — verified:** After removing the temporary route, `npm test` passed (3 suites, 15 tests); tests cover default/custom advance notice, invalid input, repository CRUD behavior, missing records and database/schema failure wrapping. `npx tsc --noEmit`, `npm run lint`, `npm ls --depth=0` and `npx expo install --check` passed. `CI=1 EXPO_OFFLINE=1 npx expo export --platform android --output-dir /tmp/reminderapp-m1-final-export` succeeded and produced the Android JS bundle.
- **Test evidence — automated:** Jest passed 3 suites and 15 tests using a mocked `SQLiteDatabase` contract. These tests cover defaults, validation, repository CRUD behavior, missing records, and database/schema failure wrapping; they do not exercise native SQLite.
- **Test evidence — physical Android:** Verified by the user on a Motorola Moto G60 running Android 12. The native SQLite smoke test passed initialization, create/read, update/read, delete/absence, and restart persistence. A persistence check run after the cleanup action did not find the marker, as expected because cleanup deletes that record. No reminder UI or notification scheduling was part of this milestone. Dependency validation used the local SDK map because remote compatibility data was unavailable.

## Milestone 2 — Manual reminder creation

- Create, edit, delete and list reminders.
- Validate date and time handling.
- Add tests.
- **Status:** Complete
- **Implementation notes:** Implemented the agreed single-screen experience using the local reminder repository: create, edit, delete with confirmation, and list sorted by due date/time. New reminders use the device-local date as their default; time is required in 24-hour `HH:mm` format. The form supports the product's 5-minute default and editable advance notice. Date and time validation reuse the shared reminder model. No notification scheduling or date-picker dependency was added. Added `@testing-library/react-native` `14.2.0` for focused screen tests. Npm reported 26 audit findings after adding this test dependency (1 low, 20 moderate, 5 high); no automatic audit fixes were applied.
- **Test evidence — verified:** `npm test` passed (4 suites, 21 tests), including manual screen list, create/default date and notice, invalid date/time, edit, and confirmed delete flows. `npx tsc --noEmit` and `npm run lint` passed. `npm ls --depth=0` passed. `npx expo install --check` reported dependencies up to date from the SDK map; remote validation remained unavailable. `CI=1 EXPO_OFFLINE=1 npx expo export --platform android --output-dir /tmp/reminderapp-m2-export` succeeded.
- **Test evidence — limitations:** Screen tests mock the repository; they verify UI-to-repository calls, not Android screen behavior. The physical Moto G60 native SQLite test was completed in Milestone 1, but this new manual UI was not separately run on-device. No notification scheduling was implemented.

## Milestone 3 — Notification engine

- Schedule notifications with configurable advance notice.
- Implement snooze, cancellation and rescheduling.
- Handle permissions, app restarts and Android limitations.
- Test on a physical Android device.
- **Status:** In progress — implementation and automated checks pass; physical Android verification is pending.
- **Implementation notes:** Added SDK 58-compatible `expo-notifications` `~58.1.12` using `npx expo install` and registered its config plugin. Each active reminder stores one scheduled notification ID in SQLite; create/edit replace that alert, while delete and completion cancel it. Notifications display the task text and use the configured advance notice (default 5 minutes). Snooze replaces the reminder alert with one scheduled 2 minutes from the latest snooze tap. A schema migration adds completion and notification-ID columns to existing databases. App startup reconciles the local reminder rows with native scheduled requests. The Expo Notifications Android manifest includes the boot receiver and `RECEIVE_BOOT_COMPLETED`, so the native library re-registers schedules after reboot; app-start reconciliation is an additional recovery path. If the configured advance-notice instant is at or before save time, the reminder is kept, no alert is scheduled, and the screen explains why. Notification permission denial leaves the local reminder intact and shows a settings hint. Android uses `bestEffort`; the app does not request exact-alarm access, and Android/OEM power handling may delay delivery. Expo SDK 58 documents that local notifications remain available in Expo Go.
- **Test evidence — automated:** `npx tsc --noEmit`, `npm run lint`, and `npm test -- --runInBand` passed (5 suites, 31 tests). Focused notification tests cover configured timing and task content, elapsed advance time, rescheduling/cancellation, repeated snooze restart, permission denial, notification scheduling failure, identifier persistence failure, and startup recovery. `npm ls --depth=0` and `npx expo install --check` passed using the local SDK dependency map. `npx expo export --platform android --output-dir /tmp/reminderapp-m3-export` passed.
- **Test evidence — physical Android:** Not run in this environment; `adb` is unavailable. Native delivery timing, permission flows, cancellation, repeat snooze timing, app restart and reboot recovery remain to be checked on the Motorola Moto G60 / Android 12. No exact delivery timing is claimed.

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
