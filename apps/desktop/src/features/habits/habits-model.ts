import { isIsoDate, isValidTime } from './habits-dates';

// Habits live in their own file (habits.json) next to mindwtr.db, so the task
// database and its sync format are never touched. Bump the schema version only
// together with a migration in normalizeHabitsData.
export const HABITS_SCHEMA_VERSION = 1;

export const HABIT_STATUSES = ['done', 'missed', 'no_chance'] as const;
export type HabitStatus = (typeof HABIT_STATUSES)[number];

export const HABIT_COLORS = {
    blue: '#3b82f6',
    green: '#22c55e',
    teal: '#14b8a6',
    violet: '#8b5cf6',
    pink: '#ec4899',
    amber: '#f59e0b',
    red: '#ef4444',
    gray: '#6b7280',
} as const;
export type HabitColor = keyof typeof HABIT_COLORS;
export const HABIT_COLOR_KEYS = Object.keys(HABIT_COLORS) as HabitColor[];
export const DEFAULT_BUILDING_FRAME_COLOR = '#8b5cf6';

const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

export const isHexColor = (value: unknown): value is string => typeof value === 'string' && HEX_COLOR_PATTERN.test(value);

const isPresetColor = (value: unknown): value is HabitColor => typeof value === 'string' && value in HABIT_COLORS;

// A habit color is either a preset key (e.g. "blue") or a custom "#rrggbb" value.
export function resolveHabitColor(color: string | undefined): string {
    if (isPresetColor(color)) return HABIT_COLORS[color];
    if (isHexColor(color)) return color;
    return HABIT_COLORS.blue;
}

export interface HabitItem {
    id: string;
    title: string;
}

// A variant decides what a session looks like on given weekdays (1 = Monday ... 7 = Sunday).
export interface HabitVariant {
    id: string;
    days: number[];
    items: HabitItem[];
}

// A session is the unit that gets a status each day, e.g. "Morning" and "Evening".
// Its id stays the same across versions so history stays continuous.
export interface HabitSession {
    id: string;
    label: string;
    time?: string;
    variants: HabitVariant[];
}

// Versions are never edited in place by normal use: a change creates a new version
// that applies from `validFrom`. Earlier days keep showing the version valid then.
export interface HabitVersion {
    id: string;
    validFrom: string;
    createdAt: string;
    sessions: HabitSession[];
}

export interface Habit {
    id: string;
    name: string;
    // Preset key or custom "#rrggbb".
    color: string;
    order: number;
    createdAt: string;
    updatedAt: string;
    // The habit is no longer scheduled from this local date on.
    archivedOn?: string;
    // Marks a habit that is still being built; shown with a frame.
    building?: boolean;
    versions: HabitVersion[];
}

export interface HabitEntry {
    id: string;
    habitId: string;
    sessionId: string;
    date: string;
    status?: HabitStatus;
    versionId?: string;
    items?: Record<string, boolean>;
    note?: string;
    createdAt: string;
    updatedAt: string;
}

export interface HabitsSettings {
    buildingFrameColor?: string;
}

// Files written by the first version may also hold a "pauses" list. Pauses were
// removed; the list is kept untouched in the file (like any unknown field) and ignored.
export interface HabitsData {
    schemaVersion: number;
    habits: Habit[];
    entries: HabitEntry[];
    settings?: HabitsSettings;
}

export function createEmptyHabitsData(): HabitsData {
    return { schemaVersion: HABITS_SCHEMA_VERSION, habits: [], entries: [] };
}

export function getBuildingFrameColor(data: HabitsData): string {
    const color = data.settings?.buildingFrameColor;
    return isHexColor(color) ? color : DEFAULT_BUILDING_FRAME_COLOR;
}

export function createHabitId(): string {
    const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
    if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord => (
    typeof value === 'object' && value !== null && !Array.isArray(value)
);

const asString = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

const asNonEmptyString = (value: unknown): string | undefined => {
    const text = asString(value);
    return text && text.trim() ? text : undefined;
};

const asTimestamp = (value: unknown, fallback: string): string => asNonEmptyString(value) ?? fallback;

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

function normalizeItem(raw: unknown): HabitItem | null {
    if (!isRecord(raw)) return null;
    const id = asNonEmptyString(raw.id);
    const title = asString(raw.title);
    if (!id || title === undefined) return null;
    return { ...raw, id, title };
}

function normalizeVariant(raw: unknown): HabitVariant | null {
    if (!isRecord(raw)) return null;
    const id = asNonEmptyString(raw.id);
    if (!id) return null;
    const days = [...new Set(asArray(raw.days).filter((day): day is number => (
        typeof day === 'number' && Number.isInteger(day) && day >= 1 && day <= 7
    )))].sort((a, b) => a - b);
    const items = asArray(raw.items).map(normalizeItem).filter((item): item is HabitItem => item !== null);
    return { ...raw, id, days, items };
}

function normalizeSession(raw: unknown): HabitSession | null {
    if (!isRecord(raw)) return null;
    const id = asNonEmptyString(raw.id);
    if (!id) return null;
    const variants = asArray(raw.variants).map(normalizeVariant).filter((variant): variant is HabitVariant => variant !== null);
    const session: HabitSession = { ...raw, id, label: asString(raw.label) ?? '', variants };
    if (isValidTime(raw.time)) session.time = raw.time;
    else delete session.time;
    return session;
}

function normalizeVersion(raw: unknown, fallbackTimestamp: string): HabitVersion | null {
    if (!isRecord(raw)) return null;
    const id = asNonEmptyString(raw.id);
    if (!id || !isIsoDate(raw.validFrom)) return null;
    const sessions = asArray(raw.sessions).map(normalizeSession).filter((session): session is HabitSession => session !== null);
    return { ...raw, id, validFrom: raw.validFrom, createdAt: asTimestamp(raw.createdAt, fallbackTimestamp), sessions };
}

function normalizeHabit(raw: unknown, index: number, fallbackTimestamp: string): Habit | null {
    if (!isRecord(raw)) return null;
    const id = asNonEmptyString(raw.id);
    if (!id) return null;
    const versions = asArray(raw.versions)
        .map((version) => normalizeVersion(version, fallbackTimestamp))
        .filter((version): version is HabitVersion => version !== null)
        .sort((a, b) => a.validFrom.localeCompare(b.validFrom));
    const color = isPresetColor(raw.color) ? raw.color : isHexColor(raw.color) ? raw.color.toLowerCase() : 'blue';
    const createdAt = asTimestamp(raw.createdAt, fallbackTimestamp);
    const habit: Habit = {
        ...raw,
        id,
        name: asString(raw.name) ?? '',
        color,
        order: typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : index,
        createdAt,
        updatedAt: asTimestamp(raw.updatedAt, createdAt),
        versions,
    };
    if (isIsoDate(raw.archivedOn)) habit.archivedOn = raw.archivedOn;
    else delete habit.archivedOn;
    if (raw.building === true) habit.building = true;
    else delete habit.building;
    return habit;
}

function normalizeEntry(raw: unknown, fallbackTimestamp: string): HabitEntry | null {
    if (!isRecord(raw)) return null;
    const id = asNonEmptyString(raw.id);
    const habitId = asNonEmptyString(raw.habitId);
    const sessionId = asNonEmptyString(raw.sessionId);
    if (!id || !habitId || !sessionId || !isIsoDate(raw.date)) return null;
    const createdAt = asTimestamp(raw.createdAt, fallbackTimestamp);
    const entry: HabitEntry = {
        ...raw,
        id,
        habitId,
        sessionId,
        date: raw.date,
        createdAt,
        updatedAt: asTimestamp(raw.updatedAt, createdAt),
    };
    if (typeof raw.status === 'string' && (HABIT_STATUSES as readonly string[]).includes(raw.status)) {
        entry.status = raw.status as HabitStatus;
    } else {
        delete entry.status;
    }
    const versionId = asNonEmptyString(raw.versionId);
    if (versionId) entry.versionId = versionId;
    else delete entry.versionId;
    if (isRecord(raw.items)) {
        const items: Record<string, boolean> = {};
        for (const [key, value] of Object.entries(raw.items)) {
            if (value === true) items[key] = true;
        }
        entry.items = items;
    } else {
        delete entry.items;
    }
    const note = asString(raw.note);
    if (note) entry.note = note;
    else delete entry.note;
    return entry;
}

function normalizeSettings(raw: unknown): HabitsSettings | undefined {
    if (!isRecord(raw)) return undefined;
    const settings: HabitsSettings = { ...raw };
    if (isHexColor(raw.buildingFrameColor)) settings.buildingFrameColor = raw.buildingFrameColor.toLowerCase();
    else delete settings.buildingFrameColor;
    return settings;
}

// Tolerant reader: drops malformed records instead of failing, and keeps unknown
// fields so data written by a newer version of the fork is not stripped.
export function normalizeHabitsData(raw: unknown, now: string = new Date().toISOString()): HabitsData {
    if (!isRecord(raw)) return createEmptyHabitsData();
    const habits = asArray(raw.habits)
        .map((habit, index) => normalizeHabit(habit, index, now))
        .filter((habit): habit is Habit => habit !== null);
    const entries = asArray(raw.entries)
        .map((entry) => normalizeEntry(entry, now))
        .filter((entry): entry is HabitEntry => entry !== null);
    const schemaVersion = typeof raw.schemaVersion === 'number' && Number.isFinite(raw.schemaVersion)
        ? Math.max(raw.schemaVersion, HABITS_SCHEMA_VERSION)
        : HABITS_SCHEMA_VERSION;
    const data: HabitsData = { ...raw, schemaVersion, habits, entries };
    const settings = normalizeSettings(raw.settings);
    if (settings) data.settings = settings;
    else delete data.settings;
    return data;
}
