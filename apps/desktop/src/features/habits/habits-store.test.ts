import { afterEach, describe, expect, it } from 'vitest';
import { findSlot } from './habits-logic';
import { createEmptyHabitsData, type HabitsData } from './habits-model';
import type { HabitsPersistence } from './habits-storage';
import { flushHabitsSavesForTests, habitsActions, resetHabitsStoreForTests, useHabitsStore } from './habits-store';

function recordingPersistence(initial: HabitsData = createEmptyHabitsData()) {
    const saved: HabitsData[] = [];
    const persistence: HabitsPersistence = {
        load: async () => ({ data: initial, location: 'memory' }),
        save: async (data) => {
            saved.push(data);
        },
    };
    return { persistence, saved };
}

const draft = {
    name: 'Meditation',
    description: '',
    color: 'violet',
    building: false,
    validFrom: '2026-12-01',
    sessions: [{ id: 's1', label: '', variants: [{ id: 'v1', days: [1, 2, 3, 4, 5, 6, 7], items: [] }] }],
};

afterEach(() => {
    resetHabitsStoreForTests();
});

describe('habits store', () => {
    it('ignores changes until the file has been loaded', async () => {
        const { persistence, saved } = recordingPersistence();
        resetHabitsStoreForTests(persistence);
        expect(habitsActions.saveDraft(undefined, draft)).toBe(false);
        await useHabitsStore.getState().ensureLoaded();
        expect(habitsActions.saveDraft(undefined, draft)).toBe(true);
        await flushHabitsSavesForTests();
        expect(saved).toHaveLength(1);
        expect(saved[0].habits[0].name).toBe('Meditation');
    });

    it('saves status changes and keeps the latest snapshot', async () => {
        const { persistence, saved } = recordingPersistence();
        resetHabitsStoreForTests(persistence);
        await useHabitsStore.getState().ensureLoaded();
        habitsActions.saveDraft(undefined, draft);
        const habitId = useHabitsStore.getState().data.habits[0].id;
        const slot = findSlot(useHabitsStore.getState().data, habitId, 's1', '2026-12-07');
        expect(slot).toBeDefined();
        habitsActions.setStatus(slot!, 'no_chance');
        await flushHabitsSavesForTests();
        const last = saved[saved.length - 1];
        expect(last.entries).toHaveLength(1);
        expect(last.entries[0].status).toBe('no_chance');
    });

    it('stays read-only when the file cannot be read', async () => {
        const saved: HabitsData[] = [];
        resetHabitsStoreForTests({
            load: async () => {
                throw new Error('locked');
            },
            save: async (data) => {
                saved.push(data);
            },
        });
        await useHabitsStore.getState().ensureLoaded();
        expect(useHabitsStore.getState().loadState).toBe('error');
        expect(useHabitsStore.getState().loadError).toBe('locked');
        expect(habitsActions.saveDraft(undefined, draft)).toBe(false);
        await flushHabitsSavesForTests();
        expect(saved).toHaveLength(0);
    });
});
