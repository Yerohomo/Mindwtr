import { exists, mkdir, readDir, readTextFile, remove, rename, writeTextFile } from '@tauri-apps/plugin-fs';
import { dirname, join } from '@tauri-apps/api/path';
import { isSandboxMode, logWarn } from '@mindwtr/core';
import { isTauriRuntime } from '../../lib/runtime';
import { invokeNative } from '../../lib/tauri-invoke';
import { createEmptyHabitsData, normalizeHabitsData, type HabitsData } from './habits-model';

export const HABITS_FILE_NAME = 'habits.json';
export const HABITS_BACKUP_DIR_NAME = 'habits-backups';
export const HABITS_BACKUPS_KEPT = 14;
const LOCAL_STORAGE_KEY = 'mindwtr:habits:data:v1';
const BACKUP_FILE_PATTERN = /^habits-\d{4}-\d{2}-\d{2}\.json$/;

export type HabitsLoadWarning = 'recoveredFromTemp' | 'recoveredFromBackup' | 'corruptFileReset';

export type HabitsLoadResult = {
    data: HabitsData;
    warning?: HabitsLoadWarning;
    location: string;
};

export interface HabitsPersistence {
    load(): Promise<HabitsLoadResult>;
    save(data: HabitsData, today: string): Promise<void>;
}

const serialize = (data: HabitsData): string => `${JSON.stringify(data, null, 2)}\n`;

const parse = (text: string): HabitsData => normalizeHabitsData(JSON.parse(text));

// habits.json lives in the same folder as mindwtr.db and data.json
// (portable build: profile\data next to mindwtr.exe; one file per workspace).
async function resolvePaths() {
    const dataJsonPath = await invokeNative<string>('get_data_path_cmd');
    const dir = await dirname(dataJsonPath);
    const file = await join(dir, HABITS_FILE_NAME);
    return {
        file,
        temp: `${file}.tmp`,
        backupDir: await join(dir, HABITS_BACKUP_DIR_NAME),
    };
}

async function readLatestBackup(backupDir: string): Promise<HabitsData | null> {
    if (!(await exists(backupDir))) return null;
    const names = (await readDir(backupDir))
        .map((entry) => entry.name)
        .filter((name): name is string => typeof name === 'string' && BACKUP_FILE_PATTERN.test(name))
        .sort()
        .reverse();
    for (const name of names) {
        try {
            return parse(await readTextFile(await join(backupDir, name)));
        } catch (error) {
            logWarn('Skipping unreadable habits backup', { scope: 'habits', context: { name }, error });
        }
    }
    return null;
}

export function createTauriHabitsPersistence(): HabitsPersistence {
    let lastBackupDay: string | null = null;

    return {
        async load() {
            const paths = await resolvePaths();
            if (await exists(paths.file)) {
                // A read error (as opposed to bad JSON) is thrown on purpose: the store
                // then stays read-only so the existing file can never be overwritten.
                const text = await readTextFile(paths.file);
                try {
                    return { data: parse(text), location: paths.file };
                } catch (error) {
                    logWarn('habits.json is not valid JSON', { scope: 'habits', error });
                    const corruptCopy = `${paths.file}.corrupt-${Date.now()}`;
                    await writeTextFile(corruptCopy, text);
                    const backup = await readLatestBackup(paths.backupDir);
                    return backup
                        ? { data: backup, warning: 'recoveredFromBackup', location: paths.file }
                        : { data: createEmptyHabitsData(), warning: 'corruptFileReset', location: paths.file };
                }
            }
            if (await exists(paths.temp)) {
                try {
                    return { data: parse(await readTextFile(paths.temp)), warning: 'recoveredFromTemp', location: paths.file };
                } catch (error) {
                    logWarn('Ignoring unreadable habits.json.tmp', { scope: 'habits', error });
                }
            }
            return { data: createEmptyHabitsData(), location: paths.file };
        },

        async save(data, today) {
            const paths = await resolvePaths();
            if (lastBackupDay !== today) {
                try {
                    await backupOncePerDay(paths.file, paths.backupDir, today);
                    lastBackupDay = today;
                } catch (error) {
                    logWarn('Habits daily backup failed', { scope: 'habits', error });
                }
            }
            // Write to a temporary file first, then swap it in, so a crash mid-write
            // never leaves a half-written habits.json behind.
            await writeTextFile(paths.temp, serialize(data));
            await rename(paths.temp, paths.file);
        },
    };
}

async function backupOncePerDay(file: string, backupDir: string, today: string): Promise<void> {
    if (!(await exists(file))) return;
    await mkdir(backupDir, { recursive: true });
    const target = await join(backupDir, `habits-${today}.json`);
    if (!(await exists(target))) {
        await writeTextFile(target, await readTextFile(file));
    }
    const names = (await readDir(backupDir))
        .map((entry) => entry.name)
        .filter((name): name is string => typeof name === 'string' && BACKUP_FILE_PATTERN.test(name))
        .sort()
        .reverse();
    for (const name of names.slice(HABITS_BACKUPS_KEPT)) {
        await remove(await join(backupDir, name));
    }
}

// Used outside the desktop shell (browser preview, tests).
export function createLocalStorageHabitsPersistence(): HabitsPersistence {
    return {
        async load() {
            try {
                const text = globalThis.localStorage?.getItem(LOCAL_STORAGE_KEY);
                return { data: text ? parse(text) : createEmptyHabitsData(), location: 'localStorage' };
            } catch {
                return { data: createEmptyHabitsData(), location: 'localStorage' };
            }
        },
        async save(data) {
            try {
                globalThis.localStorage?.setItem(LOCAL_STORAGE_KEY, serialize(data));
            } catch {
                // Browser storage may be unavailable; habits then live in memory only.
            }
        },
    };
}

// Sandbox (demo) mode must never touch real files.
export function createMemoryHabitsPersistence(): HabitsPersistence {
    let stored = createEmptyHabitsData();
    return {
        async load() {
            return { data: stored, location: 'memory' };
        },
        async save(data) {
            stored = data;
        },
    };
}

export function createDefaultHabitsPersistence(): HabitsPersistence {
    if (isSandboxMode()) return createMemoryHabitsPersistence();
    return isTauriRuntime() ? createTauriHabitsPersistence() : createLocalStorageHabitsPersistence();
}
