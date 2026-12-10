import { useEffect } from 'react';
import { create } from 'zustand';
import { getWorkspaceCache } from '../../lib/workspace-cache';

// Collapsed state of the habits panel in Focus. "Focus only" collapses it and
// remembers the previous state in `restoreTo`; leaving "Focus only" restores it.
const STORAGE_KEY = 'mindwtr:habits:panel:v1';

type PanelState = {
    collapsed: boolean;
    restoreTo: boolean | null;
};

const DEFAULT_STATE: PanelState = { collapsed: false, restoreTo: null };

function readPanelState(): PanelState {
    try {
        const raw = getWorkspaceCache()?.getItem(STORAGE_KEY);
        if (!raw) return DEFAULT_STATE;
        const parsed = JSON.parse(raw) as Partial<PanelState> | null;
        return {
            collapsed: parsed?.collapsed === true,
            restoreTo: typeof parsed?.restoreTo === 'boolean' ? parsed.restoreTo : null,
        };
    } catch {
        return DEFAULT_STATE;
    }
}

function writePanelState(state: PanelState): void {
    try {
        getWorkspaceCache()?.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
        // Storage may be unavailable; the state then lasts for this session only.
    }
}

type HabitsPanelStore = PanelState & {
    hydrated: boolean;
    hydrate: () => void;
    toggle: () => void;
    applyFocusOnly: (focusOnly: boolean) => void;
};

export const useHabitsPanelStore = create<HabitsPanelStore>((set, get) => {
    const commit = (next: PanelState) => {
        writePanelState(next);
        set({ ...next, hydrated: true });
    };
    const current = (): PanelState => {
        if (!get().hydrated) return readPanelState();
        const { collapsed, restoreTo } = get();
        return { collapsed, restoreTo };
    };

    return {
        ...DEFAULT_STATE,
        hydrated: false,
        hydrate: () => {
            if (get().hydrated) return;
            set({ ...readPanelState(), hydrated: true });
        },
        toggle: () => {
            const state = current();
            commit({ ...state, collapsed: !state.collapsed });
        },
        applyFocusOnly: (focusOnly) => {
            const state = current();
            if (focusOnly && state.restoreTo === null) {
                commit({ collapsed: true, restoreTo: state.collapsed });
            } else if (!focusOnly && state.restoreTo !== null) {
                commit({ collapsed: state.restoreTo, restoreTo: null });
            } else if (!get().hydrated) {
                set({ ...state, hydrated: true });
            }
        },
    };
});

export function useHabitsPanelCollapsed(): [boolean, () => void] {
    const collapsed = useHabitsPanelStore((state) => state.collapsed);
    const hydrate = useHabitsPanelStore((state) => state.hydrate);
    const toggle = useHabitsPanelStore((state) => state.toggle);
    useEffect(() => {
        hydrate();
    }, [hydrate]);
    return [collapsed, toggle];
}

// Called by the Focus view header with its "Focus only" state.
export function useReportFocusOnlyToHabits(focusOnly: boolean): void {
    const applyFocusOnly = useHabitsPanelStore((state) => state.applyFocusOnly);
    useEffect(() => {
        applyFocusOnly(focusOnly);
    }, [applyFocusOnly, focusOnly]);
}

export function resetHabitsPanelStoreForTests(): void {
    useHabitsPanelStore.setState({ ...DEFAULT_STATE, hydrated: false });
}
