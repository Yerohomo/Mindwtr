import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

import { getWorkspaceCache } from '../../../lib/workspace-cache';
import { cn } from '../../../lib/utils';

export const CALENDAR_PLANNER_WIDTH_KEY = 'mindwtr.calendar.planningPanelWidth';
export const CALENDAR_PLANNER_DEFAULT_WIDTH = 352;
export const CALENDAR_PLANNER_MIN_WIDTH = 280;
export const CALENDAR_PLANNER_MAX_WIDTH = 960;
const KEYBOARD_STEP = 16;

export const clampCalendarPlannerWidth = (value: number): number => (
    Math.round(Math.min(CALENDAR_PLANNER_MAX_WIDTH, Math.max(CALENDAR_PLANNER_MIN_WIDTH, value)))
);

const readStoredWidth = (): number => {
    try {
        const stored = Number(getWorkspaceCache()?.getItem(CALENDAR_PLANNER_WIDTH_KEY));
        return Number.isFinite(stored) && stored > 0 ? clampCalendarPlannerWidth(stored) : CALENDAR_PLANNER_DEFAULT_WIDTH;
    } catch {
        return CALENDAR_PLANNER_DEFAULT_WIDTH;
    }
};

const storeWidth = (value: number) => {
    try {
        getWorkspaceCache()?.setItem(CALENDAR_PLANNER_WIDTH_KEY, String(value));
    } catch {
        return;
    }
};

export function useCalendarPlannerWidth() {
    const [width, setWidthState] = useState(readStoredWidth);
    const setWidth = useCallback((value: number) => {
        const next = clampCalendarPlannerWidth(value);
        setWidthState(next);
        storeWidth(next);
    }, []);
    const resetWidth = useCallback(() => setWidth(CALENDAR_PLANNER_DEFAULT_WIDTH), [setWidth]);
    return { width, setWidth, resetWidth };
}

type CalendarPlannerResizeHandleProps = {
    width: number;
    label: string;
    onWidthChange: (value: number) => void;
    onReset: () => void;
};

export function CalendarPlannerResizeHandle({ width, label, onWidthChange, onReset }: CalendarPlannerResizeHandleProps) {
    const dragRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);
    const [dragging, setDragging] = useState(false);

    const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) return;
        const panel = event.currentTarget.parentElement;
        const startWidth = panel?.getBoundingClientRect().width || width;
        dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startWidth };
        event.currentTarget.setPointerCapture?.(event.pointerId);
        event.preventDefault();
        setDragging(true);
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
    };
    const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        onWidthChange(drag.startWidth + (drag.startX - event.clientX));
    };
    const finishDrag = (event: PointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        dragRef.current = null;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
        setDragging(false);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
    };
    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'ArrowLeft') {
            event.preventDefault();
            onWidthChange(width + KEYBOARD_STEP);
        } else if (event.key === 'ArrowRight') {
            event.preventDefault();
            onWidthChange(width - KEYBOARD_STEP);
        } else if (event.key === 'Home') {
            event.preventDefault();
            onReset();
        }
    };

    return (
        <div
            role="separator"
            aria-orientation="vertical"
            aria-label={label}
            title={label}
            aria-valuenow={width}
            aria-valuemin={CALENDAR_PLANNER_MIN_WIDTH}
            aria-valuemax={CALENDAR_PLANNER_MAX_WIDTH}
            tabIndex={0}
            data-calendar-planner-resize
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onDoubleClick={onReset}
            onKeyDown={handleKeyDown}
            className="group/resize absolute -left-4 bottom-0 top-0 z-20 hidden w-3 cursor-col-resize touch-none items-center justify-center rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 xl:flex"
        >
            <span
                aria-hidden="true"
                className={cn(
                    'h-12 w-1 rounded-full bg-border transition-colors group-hover/resize:bg-primary/60',
                    dragging && 'bg-primary',
                )}
            />
        </div>
    );
}
