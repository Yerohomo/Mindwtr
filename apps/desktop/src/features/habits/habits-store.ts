import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { logWarn } from '@mindwtr/core';
import { todayIso } from './habits-dates';
import {
    addPause,
    applyEntryChange,
    deleteHabitPermanently,
    deleteHabitVersion,
    endPause,
    isHabitActive,
    moveHabit,
    removePause,
    setHabitArchived,
    upsertHabitFromDraft,
    type HabitDraft,
    type HabitSlot,
} from './habits-logic';
import { createEmptyHabitsData, type HabitStatus, type HabitsData } from './habits-model';
import {
    createDefaultHabitsPersistence,
    type HabitsLoadWarning,
    type HabitsPersistence,
} from './habits-storage';

type LoadState = 'idle' | 'loading' | 'ready' | 'error';

type HabitsState = {
    loadState: LoadState;
    data: HabitsData;
    location?: string;
    loadError?: string;
    loadWarning?: HabitsLoadWarning;
    saveError?: string;
    ensureLoaded: () => Promise<void>;
    retryLoad: () => Promise<void>;
    mutate: (mutator: (data: HabitsData, now: string) => HabitsData) => boolean;
    dismissLoadWarning: () => void;
};

let persistence: HabitsPersistence | null = null;
let loadPromise: Promise<void> | null = null;
let pendingSave: HabitsData | null = null;
let saving: Promise<void> | null = null;

const getPersistence = (): HabitsPersistence => {
    if (!persistence) persistence = createDefaultHabitsPersistence();
    return persistence;
};

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export const useHabitsStore = create<HabitsState>((set, get) => {
    // Saves run one at a time; while one is running only the newest snapshot waits.
    const drainSaves = async () => {
        while (pendingSave) {
            const snapshot = pendingSave;
            pendingSave = null;
            try {
                await getPersistence().save(snapshot, todayIso());
                if (get().saveError) set({ saveError: undefined });
            } catch (error) {
                logWarn('Saving habits failed', { scope: 'habits', error });
                set({ saveError: errorMessage(error) });
            }
        }
    };

    const queueSave = (data: HabitsData) => {
        pendingSave = data;
        if (!saving) {
            saving = drainSaves().finally(() => {
                saving = null;
            });
        }
    };

    return {
        loadState: 'idle',
        data: createEmptyHabitsData(),

        ensureLoaded: () => {
            if (get().loadState === 'ready' || get().loadState === 'error') return Promise.resolve();
            if (loadPromise) return loadPromise;
            set({ loadState: 'loading' });
            loadPromise = getPersistence()
                .load()
                .then(
                    (result) => {
                        set({
                            loadState: 'ready',
                            data: result.data,
                            location: result.location,
                            loadWarning: result.warning,
                            loadError: undefined,
                        });
                    },
                    (error: unknown) => {
                        logWarn('Loading habits failed', { scope: 'habits', error });
                        set({ loadState: 'error', loadError: errorMessage(error) });
                    },
                )
                .finally(() => {
                    loadPromise = null;
                });
            return loadPromise;
        },

        retryLoad: () => {
            set({ loadState: 'idle', loadError: undefined });
            return get().ensureLoaded();
        },

        // Changes are ignored until the file has been read, so an unreadable
        // habits.json is never replaced by an empty one.
        mutate: (mutator) => {
            const state = get();
            if (state.loadState !== 'ready') return false;
            const next = mutator(state.data, new Date().toISOString());
            if (next === state.data) return true;
            set({ data: next });
            queueSave(next);
            return true;
        },

        dismissLoadWarning: () => set({ loadWarning: undefined }),
    };
});

export function resetHabitsStoreForTests(nextPersistence: HabitsPersistence | null = null): void {
    persistence = nextPersistence;
    loadPromise = null;
    pendingSave = null;
    saving = null;
    useHabitsStore.setState({
        loadState: 'idle',
        data: createEmptyHabitsData(),
        location: undefined,
        loadError: undefined,
        loadWarning: undefined,
        saveError: undefined,
    });
}

export const flushHabitsSavesForTests = async (): Promise<void> => {
    while (saving) await saving;
};

type SlotRef = Pick<HabitSlot, 'habit' | 'session' | 'date' | 'version' | 'variant'>;

const mutate = (mutator: (data: HabitsData, now: string) => HabitsData): boolean => (
    useHabitsStore.getState().mutate(mutator)
);

export const habitsActions = {
    setStatus: (slot: SlotRef, status: HabitStatus | null) => mutate((data, now) => (
        applyEntryChange(data, slot, { type: 'status', status }, now)
    )),
    toggleItem: (slot: SlotRef, itemId: string) => mutate((data, now) => (
        applyEntryChange(data, slot, { type: 'toggleItem', itemId }, now)
    )),
    setNote: (slot: SlotRef, note: string) => mutate((data, now) => (
        applyEntryChange(data, slot, { type: 'note', note }, now)
    )),
    saveDraft: (habitId: string | undefined, draft: HabitDraft) => mutate((data, now) => (
        upsertHabitFromDraft(data, habitId, draft, now)
    )),
    archive: (habitId: string, archivedOn: string) => mutate((data, now) => setHabitArchived(data, habitId, archivedOn, now)),
    restore: (habitId: string) => mutate((data, now) => setHabitArchived(data, habitId, undefined, now)),
    deletePermanently: (habitId: string) => mutate((data) => deleteHabitPermanently(data, habitId)),
    deleteVersion: (habitId: string, versionId: string) => mutate((data, now) => deleteHabitVersion(data, habitId, versionId, now)),
    move: (habitId: string, direction: -1 | 1, today: string) => mutate((data) => moveHabit(data, habitId, direction, today)),
    addPause: (pause: { habitId?: string; from: string; to?: string; note?: string }) => mutate((data, now) => addPause(data, pause, now)),
    endPause: (pauseId: string, lastDay: string) => mutate((data) => endPause(data, pauseId, lastDay)),
    removePause: (pauseId: string) => mutate((data) => removePause(data, pauseId)),
};

export const selectHasActiveHabits = (state: HabitsState): boolean => {
    const today = todayIso();
    return state.data.habits.some((habit) => isHabitActive(habit, today));
};

export function useEnsureHabitsLoaded(): void {
    const ensureLoaded = useHabitsStore((state) => state.ensureLoaded);
    useEffect(() => {
        void ensureLoaded();
    }, [ensureLoaded]);
}

// Local date that rolls over at midnight while the app stays open.
export function useHabitsToday(): string {
    const [today, setToday] = useState(() => todayIso());
    useEffect(() => {
        const timer = window.setInterval(() => {
            const next = todayIso();
            setToday((previous) => (previous === next ? previous : next));
        }, 30_000);
        return () => window.clearInterval(timer);
    }, []);
    return today;
}
