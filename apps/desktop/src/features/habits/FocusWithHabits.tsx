import { useEffect, useState, type ReactNode } from 'react';
import { useUiStore } from '../../store/ui-store';
import { selectHasActiveHabits, useEnsureHabitsLoaded, useHabitsStore, useHabitsToday } from './habits-store';
import { HabitsFocusPanel } from './HabitsFocusPanel';

const WIDE_QUERY = '(min-width: 1280px)';

function useIsWide(): boolean {
    const [wide, setWide] = useState(() => (
        typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(WIDE_QUERY).matches
    ));
    useEffect(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
        const query = window.matchMedia(WIDE_QUERY);
        const update = () => setWide(query.matches);
        update();
        query.addEventListener('change', update);
        return () => query.removeEventListener('change', update);
    }, []);
    return wide;
}

// Wraps the Focus view: on wide windows the habits panel sits in a sticky column on
// the right of Today's Focus; on narrow ones it sits above it. The panel can be
// collapsed (and is collapsed by "Focus only"). Without habits (or in the
// distraction-free focus mode) the Focus view renders exactly as before.
export function FocusWithHabits({ children, onOpenHabits }: { children: ReactNode; onOpenHabits: () => void }) {
    useEnsureHabitsLoaded();
    const today = useHabitsToday();
    const hasHabits = useHabitsStore(selectHasActiveHabits);
    const isFocusMode = useUiStore((state) => state.isFocusMode);
    const wide = useIsWide();

    if (!hasHabits || isFocusMode) return <>{children}</>;

    if (!wide) {
        return (
            <div className="space-y-4">
                <HabitsFocusPanel today={today} onOpenHabits={onOpenHabits} />
                {children}
            </div>
        );
    }

    return (
        <div className="grid grid-cols-[minmax(0,1fr)_300px] items-start gap-6">
            <div className="min-w-0">{children}</div>
            <aside className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto">
                <HabitsFocusPanel today={today} onOpenHabits={onOpenHabits} />
            </aside>
        </div>
    );
}
