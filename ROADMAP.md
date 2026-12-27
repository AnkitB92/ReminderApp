# Implementation roadmap

For each milestone, keep its status, implementation notes and test evidence current. Complete and verify a milestone before starting the next.

## Milestone 0 — Project foundation

- Verify Expo setup, dependencies and Android compatibility.
- Establish a clean, maintainable project structure.
- Confirm the app runs.
- **Status:** In progress — physical Android runtime verification pending
- **Implementation notes:** Installed versions are Expo `58.1.5`, React Native `0.88.2`, TypeScript `6.0.3`, ESLint `9.39.5` and `eslint-config-expo` `58.0.4`; the Expo SDK 58 installer selected the lint package versions. `npm ls --depth=0` passes and `package-lock.json` records the added lint dependencies. `npx expo install --check` reported dependencies up to date from the local SDK 58 map; the remote version service was unavailable, so that check was offline. Expo config resolves with Android/iOS/web platforms and the Router plugin. Existing Router routes are `src/app/_layout.tsx` and `src/app/index.tsx`, with `expo-router/entry`. Expo's lint command generated the root flat ESLint config. The project remains a small Expo Router starter; no reminder features were added. The installer reported 3 moderate npm audit findings; no automatic audit fix was applied.
- **Test evidence — verified:** `npx tsc --noEmit` passed; `npm run lint` passed; `npm ls --depth=0` passed. With local socket access, `CI=1 EXPO_OFFLINE=1 npx expo start --localhost --port 8081` started Metro. `GET /status` returned HTTP 200 (`packager-status:running`), and the Android route bundle returned HTTP 200 (3,946,417 bytes); Metro logged `Android Bundled 4913ms src/app/index.tsx (643 modules)`.
- **Test evidence — failed/limited:** Starting Metro inside the restricted sandbox failed because Node could not bind localhost (`listen EPERM`); granting local socket access allowed it to start. Dependency compatibility's remote check was unavailable; the local SDK map passed.
- **Test evidence — unavailable:** No Android device or emulator is attached, and `adb`/`emulator` are absent. The existing project can be opened on an Android phone in an Expo Go build matching SDK 58 without a native app build; Expo Router and Expo UI are listed as Expo Go supported in the SDK 58 docs. The phone launch and screen behavior have not been verified and still require physical-device testing.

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
