import { beforeEach, describe, expect, it } from 'vitest';
import { resetHabitsPanelStoreForTests, useHabitsPanelStore } from './habits-panel-store';

const state = () => useHabitsPanelStore.getState();

beforeEach(() => {
    globalThis.localStorage?.removeItem('mindwtr:habits:panel:v1');
    resetHabitsPanelStoreForTests();
});

describe('habits panel collapse', () => {
    it('collapses for "Focus only" and expands again afterwards', () => {
        state().applyFocusOnly(false);
        expect(state().collapsed).toBe(false);
        state().applyFocusOnly(true);
        expect(state().collapsed).toBe(true);
        state().applyFocusOnly(true);
        expect(state().collapsed).toBe(true);
        state().applyFocusOnly(false);
        expect(state().collapsed).toBe(false);
    });

    it('stays collapsed after "Focus only" when it was collapsed before', () => {
        state().toggle();
        expect(state().collapsed).toBe(true);
        state().applyFocusOnly(true);
        state().applyFocusOnly(false);
        expect(state().collapsed).toBe(true);
    });

    it('restores the state from before "Focus only" even after a manual toggle', () => {
        state().applyFocusOnly(true);
        state().toggle();
        expect(state().collapsed).toBe(false);
        state().applyFocusOnly(false);
        expect(state().collapsed).toBe(false);
        expect(state().restoreTo).toBeNull();
    });
});
