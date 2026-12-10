import { addDaysIso, isoWeekday, monthDates } from './habits-dates';
import {
    createHabitId,
    type Habit,
    type HabitEntry,
    type HabitSession,
    type HabitStatus,
    type HabitsData,
    type HabitVariant,
    type HabitVersion,
} from './habits-model';

export const BACKLOG_DAYS = 7;

export type HabitSlot = {
    key: string;
    date: string;
    habit: Habit;
    version: HabitVersion;
    session: HabitSession;
    variant: HabitVariant;
    entry?: HabitEntry;
};

export type EntryIndex = Map<string, HabitEntry>;

export const entryKey = (habitId: string, sessionId: string, date: string): string => `${habitId}|${sessionId}|${date}`;

export function indexEntries(entries: readonly HabitEntry[]): EntryIndex {
    const index: EntryIndex = new Map();
    for (const entry of entries) {
        index.set(entryKey(entry.habitId, entry.sessionId, entry.date), entry);
    }
    return index;
}

export function getEffectiveVersion(habit: Habit, date: string): HabitVersion | undefined {
    let effective: HabitVersion | undefined;
    for (const version of habit.versions) {
        if (version.validFrom <= date && (!effective || version.validFrom >= effective.validFrom)) {
            effective = version;
        }
    }
    return effective;
}

export const isHabitArchivedOn = (habit: Habit, date: string): boolean => (
    habit.archivedOn !== undefined && date >= habit.archivedOn
);

export const isHabitActive = (habit: Habit, today: string): boolean => !isHabitArchivedOn(habit, today);

export function getVariantForDay(session: HabitSession, weekday: number): HabitVariant | undefined {
    return session.variants.find((variant) => variant.days.includes(weekday));
}

export function sortHabits(habits: readonly Habit[]): Habit[] {
    return [...habits].sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
}

// Sessions keep the order set in the editor.
export function getSlotsForHabitOnDate(habit: Habit, date: string, entries: EntryIndex): HabitSlot[] {
    if (isHabitArchivedOn(habit, date)) return [];
    const version = getEffectiveVersion(habit, date);
    if (!version) return [];
    const weekday = isoWeekday(date);
    const slots: HabitSlot[] = [];
    for (const session of version.sessions) {
        const variant = getVariantForDay(session, weekday);
        if (!variant) continue;
        const key = entryKey(habit.id, session.id, date);
        slots.push({ key, date, habit, version, session, variant, entry: entries.get(key) });
    }
    return slots;
}

export function getSlotsForDate(data: HabitsData, date: string, entries: EntryIndex = indexEntries(data.entries)): HabitSlot[] {
    return sortHabits(data.habits).flatMap((habit) => getSlotsForHabitOnDate(habit, date, entries));
}

export function findSlot(
    data: HabitsData,
    habitId: string,
    sessionId: string,
    date: string,
    entries: EntryIndex = indexEntries(data.entries),
): HabitSlot | undefined {
    const habit = data.habits.find((candidate) => candidate.id === habitId);
    if (!habit) return undefined;
    return getSlotsForHabitOnDate(habit, date, entries).find((slot) => slot.session.id === sessionId);
}

export const hasSessionLabel = (version: HabitVersion | undefined, session: HabitSession): boolean => (
    Boolean(session.label.trim()) || (version?.sessions.length ?? 0) > 1
);

export function getSlotTitle(habit: Habit, session: HabitSession, version?: HabitVersion): string {
    const label = session.label.trim() || (session.time ?? '');
    if (!label || !hasSessionLabel(version, session)) return habit.name;
    return `${habit.name} · ${label}`;
}

export type TimeBucket = 'morning' | 'afternoon' | 'evening' | 'anytime';
export const TIME_BUCKETS: TimeBucket[] = ['morning', 'afternoon', 'evening', 'anytime'];

export function getTimeBucket(time: string | undefined): TimeBucket {
    if (!time) return 'anytime';
    const hour = Number(time.slice(0, 2));
    if (hour < 12) return 'morning';
    if (hour < 17) return 'afternoon';
    return 'evening';
}

// "today X/Y": X counts sessions with any status (done, missed or no opportunity),
// Y counts sessions planned for today.
export function countProgress(slots: readonly HabitSlot[]): { marked: number; total: number } {
    const marked = slots.filter((slot) => slot.entry?.status).length;
    return { marked, total: slots.length };
}

export function countCheckedItems(slot: HabitSlot): { checked: number; total: number } {
    const total = slot.variant.items.length;
    const checked = slot.variant.items.filter((item) => slot.entry?.items?.[item.id]).length;
    return { checked, total };
}

// Unmarked sessions from the previous days (newest first).
export function getBacklogSlots(data: HabitsData, today: string, days: number = BACKLOG_DAYS): HabitSlot[] {
    const entries = indexEntries(data.entries);
    const slots: HabitSlot[] = [];
    for (let offset = 1; offset <= days; offset += 1) {
        const date = addDaysIso(today, -offset);
        for (const slot of getSlotsForDate(data, date, entries)) {
            if (!slot.entry?.status) slots.push(slot);
        }
    }
    return slots;
}

export type MonthCellKind = 'none' | 'future' | 'unmarked' | HabitStatus;

export type MonthCell = {
    date: string;
    kind: MonthCellKind;
    slot?: HabitSlot;
};

export type MonthRow = {
    key: string;
    habit: Habit;
    sessionId: string;
    title: string;
    cells: MonthCell[];
};

export function getMonthRows(data: HabitsData, year: number, month: number, today: string): MonthRow[] {
    const dates = monthDates(year, month);
    const entries = indexEntries(data.entries);
    const rows: MonthRow[] = [];
    for (const habit of sortHabits(data.habits)) {
        const sessionOrder: string[] = [];
        const sessionTitles = new Map<string, string>();
        for (const date of dates) {
            if (isHabitArchivedOn(habit, date)) continue;
            const version = getEffectiveVersion(habit, date);
            if (!version) continue;
            for (const session of version.sessions) {
                if (!sessionOrder.includes(session.id)) sessionOrder.push(session.id);
                sessionTitles.set(session.id, getSlotTitle(habit, session, version));
            }
        }
        for (const sessionId of sessionOrder) {
            const cells: MonthCell[] = dates.map((date) => {
                const slot = getSlotsForHabitOnDate(habit, date, entries)
                    .find((candidate) => candidate.session.id === sessionId);
                if (!slot) return { date, kind: 'none' };
                if (slot.entry?.status) return { date, kind: slot.entry.status, slot };
                if (date > today) return { date, kind: 'future', slot };
                return { date, kind: 'unmarked', slot };
            });
            rows.push({
                key: `${habit.id}|${sessionId}`,
                habit,
                sessionId,
                title: sessionTitles.get(sessionId) ?? habit.name,
                cells,
            });
        }
    }
    return rows;
}

// ---------------------------------------------------------------------------
// Entry changes
// ---------------------------------------------------------------------------

export type EntryChange =
    | { type: 'status'; status: HabitStatus | null }
    | { type: 'toggleItem'; itemId: string }
    | { type: 'note'; note: string };

const isEntryEmpty = (entry: HabitEntry): boolean => (
    !entry.status && !entry.note && !Object.values(entry.items ?? {}).some(Boolean)
);

export function applyEntryChange(
    data: HabitsData,
    slot: Pick<HabitSlot, 'habit' | 'session' | 'date' | 'version' | 'variant'>,
    change: EntryChange,
    now: string,
): HabitsData {
    const index = data.entries.findIndex((entry) => (
        entry.habitId === slot.habit.id && entry.sessionId === slot.session.id && entry.date === slot.date
    ));
    const existing = index >= 0 ? data.entries[index] : undefined;
    const next: HabitEntry = existing
        ? { ...existing, updatedAt: now }
        : {
            id: createHabitId(),
            habitId: slot.habit.id,
            sessionId: slot.session.id,
            date: slot.date,
            createdAt: now,
            updatedAt: now,
        };
    next.versionId = slot.version.id;

    if (change.type === 'status') {
        if (change.status) next.status = change.status;
        else delete next.status;
    } else if (change.type === 'note') {
        const note = change.note.trim();
        if (note) next.note = note;
        else delete next.note;
    } else {
        const items = { ...(next.items ?? {}) };
        if (items[change.itemId]) delete items[change.itemId];
        else items[change.itemId] = true;
        next.items = items;
        const allChecked = slot.variant.items.length > 0 && slot.variant.items.every((item) => items[item.id]);
        if (allChecked && !next.status) next.status = 'done';
    }

    const entries = [...data.entries];
    if (isEntryEmpty(next)) {
        if (index >= 0) entries.splice(index, 1);
    } else if (index >= 0) {
        entries[index] = next;
    } else {
        entries.push(next);
    }
    return { ...data, entries };
}

// ---------------------------------------------------------------------------
// Habit definitions and versions
// ---------------------------------------------------------------------------

export type HabitDraft = {
    name: string;
    color: string;
    building: boolean;
    validFrom: string;
    sessions: HabitSession[];
};

export type DraftError =
    | 'nameRequired'
    | 'validFromRequired'
    | 'sessionRequired'
    | 'sessionDaysRequired'
    | 'overlappingDays'
    | 'sessionLabelRequired';

export function createEmptySession(label = ''): HabitSession {
    return {
        id: createHabitId(),
        label,
        variants: [{ id: createHabitId(), days: [1, 2, 3, 4, 5, 6, 7], items: [] }],
    };
}

export function createNewHabitDraft(today: string): HabitDraft {
    return { name: '', color: 'blue', building: false, validFrom: today, sessions: [createEmptySession()] };
}

const cloneSessions = (sessions: readonly HabitSession[]): HabitSession[] => (
    sessions.map((session) => ({
        ...session,
        variants: session.variants.map((variant) => ({
            ...variant,
            days: [...variant.days],
            items: variant.items.map((item) => ({ ...item })),
        })),
    }))
);

export function draftFromHabit(habit: Habit, today: string): HabitDraft {
    const version = getEffectiveVersion(habit, today) ?? habit.versions[habit.versions.length - 1];
    return {
        name: habit.name,
        color: habit.color,
        building: habit.building === true,
        validFrom: today,
        sessions: cloneSessions(version?.sessions ?? [createEmptySession()]),
    };
}

// Trims texts, drops empty checklist items and variants without days.
export function cleanSessions(sessions: readonly HabitSession[]): HabitSession[] {
    return cloneSessions(sessions).map((session) => {
        const cleaned: HabitSession = {
            ...session,
            label: session.label.trim(),
            variants: session.variants
                .map((variant) => ({
                    ...variant,
                    days: [...new Set(variant.days)].filter((day) => day >= 1 && day <= 7).sort((a, b) => a - b),
                    items: variant.items
                        .map((item) => ({ ...item, title: item.title.trim() }))
                        .filter((item) => item.title),
                }))
                .filter((variant) => variant.days.length > 0),
        };
        if (!session.time) delete cleaned.time;
        return cleaned;
    });
}

export function validateHabitDraft(draft: HabitDraft): DraftError[] {
    const errors = new Set<DraftError>();
    if (!draft.name.trim()) errors.add('nameRequired');
    if (!draft.validFrom) errors.add('validFromRequired');
    if (draft.sessions.length === 0) errors.add('sessionRequired');
    for (const session of draft.sessions) {
        if (draft.sessions.length > 1 && !session.label.trim() && !session.time) errors.add('sessionLabelRequired');
        const usedDays = new Set<number>();
        let dayCount = 0;
        for (const variant of session.variants) {
            for (const day of variant.days) {
                if (usedDays.has(day)) errors.add('overlappingDays');
                usedDays.add(day);
                dayCount += 1;
            }
        }
        if (dayCount === 0) errors.add('sessionDaysRequired');
    }
    return [...errors];
}

const sessionsSignature = (sessions: readonly HabitSession[]): string => JSON.stringify(cleanSessions(sessions));

export function createHabitFromDraft(draft: HabitDraft, order: number, now: string): Habit {
    const habit: Habit = {
        id: createHabitId(),
        name: draft.name.trim(),
        color: draft.color,
        order,
        createdAt: now,
        updatedAt: now,
        versions: [{ id: createHabitId(), validFrom: draft.validFrom, createdAt: now, sessions: cleanSessions(draft.sessions) }],
    };
    if (draft.building) habit.building = true;
    return habit;
}

// Name, color and the "building" flag are not versioned. Content changes create a
// version valid from draft.validFrom; a version with the same date is replaced (e.g. a typo fix).
export function applyDraftToHabit(habit: Habit, draft: HabitDraft, now: string): Habit {
    const sessions = cleanSessions(draft.sessions);
    const updated: Habit = { ...habit, name: draft.name.trim(), color: draft.color, updatedAt: now };
    if (draft.building) updated.building = true;
    else delete updated.building;
    const effective = getEffectiveVersion(habit, draft.validFrom);
    if (effective && sessionsSignature(effective.sessions) === sessionsSignature(sessions)) {
        return updated;
    }
    const versions = habit.versions.filter((version) => version.validFrom !== draft.validFrom);
    versions.push({ id: createHabitId(), validFrom: draft.validFrom, createdAt: now, sessions });
    versions.sort((a, b) => a.validFrom.localeCompare(b.validFrom));
    return { ...updated, versions };
}

export function upsertHabitFromDraft(data: HabitsData, habitId: string | undefined, draft: HabitDraft, now: string): HabitsData {
    if (!habitId) {
        const order = data.habits.reduce((max, habit) => Math.max(max, habit.order), -1) + 1;
        return { ...data, habits: [...data.habits, createHabitFromDraft(draft, order, now)] };
    }
    return {
        ...data,
        habits: data.habits.map((habit) => (habit.id === habitId ? applyDraftToHabit(habit, draft, now) : habit)),
    };
}

export function deleteHabitVersion(data: HabitsData, habitId: string, versionId: string, now: string): HabitsData {
    return {
        ...data,
        habits: data.habits.map((habit) => {
            if (habit.id !== habitId || habit.versions.length <= 1) return habit;
            return { ...habit, updatedAt: now, versions: habit.versions.filter((version) => version.id !== versionId) };
        }),
    };
}

export function setHabitArchived(data: HabitsData, habitId: string, archivedOn: string | undefined, now: string): HabitsData {
    return {
        ...data,
        habits: data.habits.map((habit) => {
            if (habit.id !== habitId) return habit;
            const next: Habit = { ...habit, updatedAt: now };
            if (archivedOn) next.archivedOn = archivedOn;
            else delete next.archivedOn;
            return next;
        }),
    };
}

export function deleteHabitPermanently(data: HabitsData, habitId: string): HabitsData {
    return {
        ...data,
        habits: data.habits.filter((habit) => habit.id !== habitId),
        entries: data.entries.filter((entry) => entry.habitId !== habitId),
    };
}

// Applies the order of `orderedIds` (e.g. after a drag); other habits keep
// their relative order after them.
export function reorderHabits(data: HabitsData, orderedIds: readonly string[]): HabitsData {
    const position = new Map(orderedIds.map((id, index) => [id, index]));
    const rest = sortHabits(data.habits).filter((habit) => !position.has(habit.id));
    rest.forEach((habit, index) => position.set(habit.id, orderedIds.length + index));
    return {
        ...data,
        habits: data.habits.map((habit) => {
            const order = position.get(habit.id) ?? habit.order;
            return order === habit.order ? habit : { ...habit, order };
        }),
    };
}

export function setBuildingFrameColor(data: HabitsData, color: string): HabitsData {
    return { ...data, settings: { ...(data.settings ?? {}), buildingFrameColor: color } };
}

// Moves an element of a list (used by drag and drop).
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
    if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return [...items];
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    return next;
}
