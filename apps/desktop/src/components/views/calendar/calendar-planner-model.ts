import {
    applyFilter,
    DEFAULT_FOCUS_SORT_BY,
    FOCUS_SORT_OPTIONS,
    hasTimeComponent,
    isTaskVisibleInArea,
    safeParseDate,
    sortFocusNextActions,
    sortTasksBySavedPreference,
    type AreaVisibilityContext,
    type FilterCriteria,
    type Project,
    type SortField,
    type Task,
} from '@mindwtr/core';

import {
    emptyCollapsedGroups,
    FOCUS_AXES,
    sanitizeAxis,
    sanitizeCollapsedGroups,
    type CollapsedGroups,
    type NextGroupBy,
} from '../list/next-grouping';
import { formatDateInputValue } from './calendar-primitives';

export type CalendarPlannerScope = 'unplanned' | 'all';

export type CalendarPlannerViewState = {
    scope: CalendarPlannerScope;
    sortBy: SortField;
    groupBy: NextGroupBy;
    collapsedGroups: CollapsedGroups<NextGroupBy>;
};

export const CALENDAR_PLANNER_VIEW_STATE_KEY = 'mindwtr:view:calendarPlanner:v1';

export const DEFAULT_CALENDAR_PLANNER_VIEW_STATE: CalendarPlannerViewState = {
    scope: 'unplanned',
    sortBy: DEFAULT_FOCUS_SORT_BY,
    groupBy: 'none',
    collapsedGroups: emptyCollapsedGroups(FOCUS_AXES),
};

export function sanitizeCalendarPlannerViewState(
    value: unknown,
    fallback: CalendarPlannerViewState,
): CalendarPlannerViewState {
    const parsed: Record<string, unknown> = value && typeof value === 'object' && !Array.isArray(value)
        ? value as Record<string, unknown>
        : {};
    const sortBy = FOCUS_SORT_OPTIONS.find((option) => option === parsed.sortBy);
    return {
        scope: parsed.scope === 'all' || parsed.scope === 'unplanned' ? parsed.scope : fallback.scope,
        sortBy: sortBy ?? fallback.sortBy,
        groupBy: sanitizeAxis(FOCUS_AXES, parsed.groupBy, fallback.groupBy),
        collapsedGroups: sanitizeCollapsedGroups(FOCUS_AXES, parsed.collapsedGroups, fallback.collapsedGroups),
    };
}

export const startOfLocalDay = (date: Date): Date => (
    new Date(date.getFullYear(), date.getMonth(), date.getDate())
);

export const addLocalDays = (date: Date, days: number): Date => (
    new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
);

export function isTaskPlannedFrom(task: Pick<Task, 'startTime'>, dayStart: Date): boolean {
    if (!task.startTime) return false;
    const start = safeParseDate(task.startTime);
    return Boolean(start && start.getTime() >= dayStart.getTime());
}

export type CalendarPlannerScopeTasks = Record<CalendarPlannerScope, Task[]>;

export function getCalendarPlannerScopeTasks({
    tasks,
    now,
    visibility,
}: {
    tasks: readonly Task[];
    now: Date;
    visibility: AreaVisibilityContext;
}): CalendarPlannerScopeTasks {
    const today = startOfLocalDay(now);
    const all = tasks.filter((task) => task.status === 'next' && isTaskVisibleInArea(task, visibility));
    return {
        all,
        unplanned: all.filter((task) => !isTaskPlannedFrom(task, today)),
    };
}

export function filterCalendarPlannerTasks(
    tasks: readonly Task[],
    {
        criteria,
        searchQuery,
        projects,
        now,
    }: {
        criteria: FilterCriteria | undefined;
        searchQuery: string;
        projects: Project[];
        now: Date;
    },
): Task[] {
    const query = searchQuery.trim().toLowerCase();
    const searched = query
        ? tasks.filter((task) => task.title.toLowerCase().includes(query))
        : tasks;
    return applyFilter(searched, criteria, { projects, now, tokenMatchMode: 'all' });
}

export function sortCalendarPlannerTasks(
    tasks: readonly Task[],
    {
        sortBy,
        now,
        prioritizeByPriority,
        projects,
        sortOrder,
    }: {
        sortBy: SortField;
        now: Date;
        prioritizeByPriority: boolean;
        projects: Project[];
        sortOrder?: 'asc' | 'desc';
    },
): Task[] {
    if (sortBy === DEFAULT_FOCUS_SORT_BY) {
        return sortFocusNextActions([...tasks], { now, prioritizeByPriority, projects });
    }
    return sortTasksBySavedPreference([...tasks], sortBy, { projects, prioritizeByPriority, sortOrder });
}

export type CalendarPlannerQuickDayId = 'today' | 'tomorrow' | 'nextWeek';

export type CalendarPlannerQuickDay = {
    id: CalendarPlannerQuickDayId;
    date: Date;
};

export function getCalendarPlannerQuickDays(now: Date, weekStartsOn: number): CalendarPlannerQuickDay[] {
    const today = startOfLocalDay(now);
    const tomorrow = addLocalDays(today, 1);
    const daysUntilNextWeek = ((weekStartsOn - today.getDay() + 7) % 7) || 7;
    const nextWeek = addLocalDays(today, daysUntilNextWeek);
    const days: CalendarPlannerQuickDay[] = [
        { id: 'today', date: today },
        { id: 'tomorrow', date: tomorrow },
    ];
    if (nextWeek.getTime() !== tomorrow.getTime()) {
        days.push({ id: 'nextWeek', date: nextWeek });
    }
    return days;
}

export function getPlannedStartTimeForDay(task: Pick<Task, 'startTime'>, day: Date): string {
    if (hasTimeComponent(task.startTime)) {
        const existing = safeParseDate(task.startTime);
        if (existing) {
            return new Date(
                day.getFullYear(),
                day.getMonth(),
                day.getDate(),
                existing.getHours(),
                existing.getMinutes(),
                existing.getSeconds(),
                existing.getMilliseconds(),
            ).toISOString();
        }
    }
    return formatDateInputValue(day);
}
