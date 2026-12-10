# About this fork

This is a personal fork of [Mindwtr](https://github.com/dongdongbh/Mindwtr).
It is based on upstream `main` at commit `be98086` (desktop app 1.4.0) and targets
the **Windows portable** desktop build only.

Mindwtr is licensed under the GNU AGPL-3.0 (see `LICENSE`). This fork is a modified
version; changes are listed below with their dates.

## Changes

### 2026-12-10: Habit descriptions

- A habit can have an optional description, edited like a task description:
  Markdown with a formatting toolbar, undo and a preview.
- The description is shown under the habit in the Habits view list (long text is
  shortened with a More button). It is not shown in the Focus panel.
- The description is not versioned: editing it changes it for all days, like the name.
- It is stored as an optional `description` field in `habits.json`; files without it
  work as before.

### 2026-12-10: Habits

A habit tracker in the desktop app, kept separate from tasks. It shows what was done
without percentages or streaks.

**Habits panel in the Focus view**
- Sits to the right of Today's Focus on wide windows and above the list on narrow ones.
- Shows only habits planned for today, grouped by time of day (morning, during the day,
  evening, any time).
- The header shows "today X/Y": sessions marked today out of sessions planned today.
- Each session has three status buttons: **Done**, **Not done** and **No opportunity**.
  Clicking the active status again clears it.
- Clicking a session opens its item checklist and a note. Ticking every item marks
  the session as done.
- **Backlog:** sessions from the last 7 days without a status are listed so they can
  be filled in later.
- The panel collapses like the Focus sections. "Focus only" collapses it, and leaving
  "Focus only" restores the previous state.

**Habits view (sidebar)**
- **Month calendar:** one row per habit session and one cell per day, colored by status.
  A dot marks a note, and days when the habit was not planned are shown as such.
  Clicking a cell shows that day's details and lets you change the status or the note.
- **Habit list:** drag handles to reorder, edit, archive, and a version history.
- **Archive:** archived habits keep their history in the calendar and can be restored
  or deleted permanently.

**Habit editor**
- **Name and color:** 8 preset colors or a custom color from the app's color picker.
- **Sessions:** a habit can have several sessions a day (e.g. a morning and an evening
  workout), each with an optional name and time.
- **Day variants:** a session can have different content on different days
  (e.g. Mon–Fri and Sat–Sun). Days without a variant are not planned.
- **Items:** an optional checklist per variant (e.g. single exercises).
- Sessions and items are reordered with drag handles.

**Versions**
- Editing a habit asks for a "valid from" date. Changes apply from that day,
  and earlier days keep the previous version. The calendar always shows what
  the habit looked like on a given day.
- A version added by mistake can be deleted from the version history.
  Name and color are not versioned and change everywhere.

**Habits being built**
- A habit can be marked as one you are building. It then gets a frame in the Focus
  panel, the habit list, the calendar and the backlog.
- One frame color is shared by all such habits and is set in the Habits view.

**Languages**
- The habits UI has English and Polish texts and follows the app language.

### 2026-12-10: Calendar planning panel

The side panel of the Calendar view was rebuilt so any next action can be planned on a
day or at an hour, the same way tasks are browsed in Focus.

**What the panel lists**
- Every next action, not only the first 8. Projects that are not active and the area
  filter hide tasks, as in Focus.
- Two scopes: **Unplanned** (no start date from today on) and **All Next** (also tasks
  that are already planned, with their planned date shown).

**Finding tasks**
- Title search and the Focus filters panel (contexts and tags, projects, dates, location,
  priority, energy, time estimate).
- The saved Focus filters show as chips and can be applied with one click. Filters cannot
  be saved from the calendar.
- Sorting and grouping use the same options as Focus. Scope, sorting, grouping and
  collapsed groups are remembered separately from Focus.

**Planning**
- Drag a task onto an hour (Day and Week views) to set its start time.
- Drag a task onto a day (month cell or the Schedule list) to plan it for that day. A task
  without a time stays without one; a task that already has a time keeps it. Hold **Alt**
  while dropping to set the due date instead, as the old panel did.
- Each task has quick buttons: **Today**, **Tomorrow** and the first day of next week.
  A toast offers Undo.
- With a day selected in the calendar, **Schedule** picks the first free hour on that day,
  as before.
- A task that already has a start date can be removed from the calendar with the
  calendar-x button, or by dragging it from the calendar back onto the panel.
- Drag a task onto the **All day** row of Day and Week to make it an all-day task on that day.
  This also works for timed blocks already in the calendar: their time is removed.
  The row is highlighted while a task is dragged over it.
- On wide windows the panel stays in view while the calendar scrolls.
- The panel width can be changed by dragging its left edge (or with the arrow keys when the
  edge has focus). Double-click or Home resets it. The width is remembered, and the panel
  never takes more than 60% of the space.

**Languages**
- The new panel texts have English and Polish versions and follow the app language.

### 2026-12-10: Portable Windows build

Added `.github/workflows/build-portable-windows.yml`, which builds an unsigned
portable ZIP for Windows.

- Runs on pushes and pull requests to `main` and `head`, or manually from
  **Actions → Build portable (Windows) → Run workflow**.
- The ZIP is attached to the workflow run under **Artifacts**. The ZIP contains
  `mindwtr.exe`, the portable marker file, an empty `profile` folder and a short README.
- A manual run can also publish the ZIP as a GitHub pre-release.
- Three Linux jobs run next to the Windows build and do not block it: **Desktop
  TypeScript** (`tsc --noEmit`), **Fork tests** (habits, calendar and i18n tests) and
  **Comment policy** (`scripts/ci/check_comments.py`). When the fork tests fail on a pull
  request, the end of the test output is posted as a comment on that pull request.

## Data and compatibility

- Habits are stored in `habits.json` next to the task database
  (`profile\data\` in the portable build), with daily backups in `habits-backups\`
  (last 14 kept).
- Saving goes through a temporary file. If `habits.json` cannot be read,
  saving is turned off so the file is not overwritten.
- Task data, sync and settings are not changed. Removing the habits feature
  leaves existing task data untouched.
- The calendar panel only writes fields tasks already have: `startTime` (a date such as
  `2026-12-11`, or a date and time), `dueDate` (Alt + drop), and clears `startTime` and
  `relativeStartOffset` when a task is removed from the calendar. Its view settings are
  kept in the app's local view cache under `mindwtr:view:calendarPlanner:v1`, and its width
  under `mindwtr.calendar.planningPanelWidth`.
- Habits are not synced between devices.

## Upstream files changed

- `apps/desktop/src/components/Layout.tsx`: sidebar entry, Habits view routing, Focus view width.
- `apps/desktop/src/components/views/agenda/AgendaHeader.tsx`: passes the "Focus only" state to the habits panel.
- `apps/desktop/src/components/views/CalendarView.tsx`: planning drops on days, Alt for due dates,
  all-day drops, removing tasks dropped on the panel, resizable panel width.
- `apps/desktop/src/components/views/calendar/CalendarPlanningPanel.tsx`: rewritten panel.
- `apps/desktop/src/components/views/calendar/useDesktopCalendarController.ts`: `planTaskForDay`
  (with an all-day option), `weekStartsOn`; the old 8-task candidate list was removed.
- `apps/desktop/src/lib/calendar-task-drag.ts`: `planning` drag kind and a marker for
  scheduled calendar items.
- `apps/desktop/src/test/i18n-missing-keys.test.ts`: two keys of the old panel left the
  known-missing list.

New code lives in `apps/desktop/src/features/habits/` and, for the calendar panel, in
`apps/desktop/src/components/views/calendar/` (`calendar-planner-*.ts(x)`, `use-calendar-planner.ts`).
