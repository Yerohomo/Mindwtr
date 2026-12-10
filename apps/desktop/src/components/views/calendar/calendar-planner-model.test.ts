import { describe, expect, it } from 'vitest';
import type { Project, Task } from '@mindwtr/core';

import {
    DEFAULT_CALENDAR_PLANNER_VIEW_STATE,
    filterCalendarPlannerTasks,
    getCalendarPlannerQuickDays,
    getCalendarPlannerScopeTasks,
    getPlannedStartTimeForDay,
    sanitizeCalendarPlannerViewState,
    sortCalendarPlannerTasks,
} from './calendar-planner-model';

const makeTask = (overrides: Partial<Task> = {}): Task => ({
    id: 'task-1',
    title: 'Task',
    status: 'next',
    tags: [],
    contexts: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
});

const visibility = {
    areaById: new Map(),
    projectById: new Map<string, Project>(),
    resolvedAreaFilter: { included: [], excluded: [] },
};

describe('calendar planner view state', () => {
    it('falls back to defaults for unknown values', () => {
        expect(sanitizeCalendarPlannerViewState(
            { scope: 'later', sortBy: 'alphabet', groupBy: 'colour' },
            DEFAULT_CALENDAR_PLANNER_VIEW_STATE,
        )).toEqual(DEFAULT_CALENDAR_PLANNER_VIEW_STATE);
        expect(sanitizeCalendarPlannerViewState(null, DEFAULT_CALENDAR_PLANNER_VIEW_STATE))
            .toEqual(DEFAULT_CALENDAR_PLANNER_VIEW_STATE);
    });

    it('keeps valid scope, sort, grouping and collapsed groups', () => {
        const state = sanitizeCalendarPlannerViewState({
            scope: 'all',
            sortBy: 'due',
            groupBy: 'project',
            collapsedGroups: { project: ['project-1'] },
        }, DEFAULT_CALENDAR_PLANNER_VIEW_STATE);
        expect(state.scope).toBe('all');
        expect(state.sortBy).toBe('due');
        expect(state.groupBy).toBe('project');
        expect(state.collapsedGroups.project).toEqual(['project-1']);
    });
});

describe('getCalendarPlannerScopeTasks', () => {
    it('lists every next action and splits off the ones planned from today on', () => {
        const now = new Date(2026, 11, 10, 15, 30);
        const tasks = [
            makeTask({ id: 'plain' }),
            makeTask({ id: 'past-start', startTime: new Date(2026, 11, 9, 9, 0).toISOString() }),
            makeTask({ id: 'today-date', startTime: '2026-12-10' }),
            makeTask({ id: 'today-early', startTime: new Date(2026, 11, 10, 8, 0).toISOString() }),
            makeTask({ id: 'next-week', startTime: '2026-12-14' }),
            makeTask({ id: 'focused', isFocusedToday: true }),
            makeTask({ id: 'inbox', status: 'inbox' }),
            makeTask({ id: 'someday', status: 'someday' }),
            makeTask({ id: 'done', status: 'done' }),
            makeTask({ id: 'deleted', deletedAt: '2026-12-05T00:00:00.000Z' }),
        ];

        const result = getCalendarPlannerScopeTasks({ tasks, now, visibility });

        expect(result.all.map((task) => task.id)).toEqual([
            'plain', 'past-start', 'today-date', 'today-early', 'next-week', 'focused',
        ]);
        expect(result.unplanned.map((task) => task.id)).toEqual(['plain', 'past-start', 'focused']);
    });
});

describe('filterCalendarPlannerTasks', () => {
    it('matches the title search and the filter criteria', () => {
        const tasks = [
            makeTask({ id: 'call', title: 'Call the accountant', contexts: ['@phone'] }),
            makeTask({ id: 'write', title: 'Write the report', contexts: ['@computer'] }),
            makeTask({ id: 'call-home', title: 'Call home', contexts: ['@computer'] }),
        ];
        const now = new Date(2026, 11, 10);

        expect(filterCalendarPlannerTasks(tasks, { criteria: {}, searchQuery: ' CALL ', projects: [], now })
            .map((task) => task.id)).toEqual(['call', 'call-home']);
        expect(filterCalendarPlannerTasks(tasks, { criteria: { contexts: ['@computer'] }, searchQuery: '', projects: [], now })
            .map((task) => task.id)).toEqual(['write', 'call-home']);
    });
});

describe('sortCalendarPlannerTasks', () => {
    it('sorts by due date when asked', () => {
        const tasks = [
            makeTask({ id: 'late', dueDate: '2026-12-20' }),
            makeTask({ id: 'none' }),
            makeTask({ id: 'soon', dueDate: '2026-12-12' }),
        ];
        const sorted = sortCalendarPlannerTasks(tasks, {
            sortBy: 'due',
            now: new Date(2026, 11, 10),
            prioritizeByPriority: false,
            projects: [],
        });
        expect(sorted.map((task) => task.id)).toEqual(['soon', 'late', 'none']);
    });

    it('puts due-soon work first with the default Focus order', () => {
        const tasks = [
            makeTask({ id: 'no-due', createdAt: '2026-11-01T00:00:00.000Z' }),
            makeTask({ id: 'due-soon', dueDate: '2026-12-12', createdAt: '2026-12-05T00:00:00.000Z' }),
        ];
        const sorted = sortCalendarPlannerTasks(tasks, {
            sortBy: 'default',
            now: new Date(2026, 11, 10),
            prioritizeByPriority: false,
            projects: [],
        });
        expect(sorted.map((task) => task.id)).toEqual(['due-soon', 'no-due']);
    });
});

describe('getCalendarPlannerQuickDays', () => {
    it('offers today, tomorrow and the start of next week', () => {
        const days = getCalendarPlannerQuickDays(new Date(2026, 11, 10, 18, 0), 1);
        expect(days.map((day) => day.id)).toEqual(['today', 'tomorrow', 'nextWeek']);
        expect(days.map((day) => day.date)).toEqual([
            new Date(2026, 11, 10),
            new Date(2026, 11, 11),
            new Date(2026, 11, 14),
        ]);
    });

    it('skips next week when it starts tomorrow', () => {
        const days = getCalendarPlannerQuickDays(new Date(2026, 11, 13, 9, 0), 1);
        expect(days.map((day) => day.id)).toEqual(['today', 'tomorrow']);
    });

    it('jumps a full week when next week starts today', () => {
        const days = getCalendarPlannerQuickDays(new Date(2026, 11, 14, 9, 0), 1);
        expect(days.find((day) => day.id === 'nextWeek')?.date).toEqual(new Date(2026, 11, 21));
    });
});

describe('getPlannedStartTimeForDay', () => {
    it('plans a task without a start time for the whole day', () => {
        expect(getPlannedStartTimeForDay({}, new Date(2026, 11, 11))).toBe('2026-12-11');
        expect(getPlannedStartTimeForDay({ startTime: '2026-12-01' }, new Date(2026, 11, 11))).toBe('2026-12-11');
    });

    it('keeps the time of day of a task that already has one', () => {
        const startTime = new Date(2026, 11, 1, 10, 30).toISOString();
        expect(getPlannedStartTimeForDay({ startTime }, new Date(2026, 11, 11)))
            .toBe(new Date(2026, 11, 11, 10, 30).toISOString());
    });
});
