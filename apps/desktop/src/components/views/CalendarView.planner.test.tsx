import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Area, Project, Section, Task } from '@mindwtr/core';

import { LanguageProvider } from '../../contexts/language-context';
import { CalendarView } from './CalendarView';
import { setCalendarTaskDragData } from '../../lib/calendar-task-drag';

const storeMocks = vi.hoisted(() => {
    const taskStoreState = {
        addArea: vi.fn(async () => null),
        addProject: vi.fn(async () => null),
        addTask: vi.fn(async () => ({ success: true, id: 'task-new' })),
        areas: [] as Area[],
        deleteTask: vi.fn(async () => ({ success: true })),
        duplicateTask: vi.fn(async () => ({ success: true, id: 'task-dup' })),
        getDerivedState: () => ({
            allContexts: [],
            allTags: [],
            projectMap: new Map(taskStoreState.projects.map((project) => [project.id, project])),
        }),
        moveTask: vi.fn(async () => ({ success: true })),
        people: [] as Array<{ id: string; name: string }>,
        projects: [] as Project[],
        sections: [] as Section[],
        promoteTaskToProject: vi.fn(async () => ({ success: true, id: 'project-new' })),
        restoreTask: vi.fn(async () => ({ success: true })),
        setError: vi.fn(),
        setHighlightTask: vi.fn(),
        settings: {
            diagnostics: { loggingEnabled: false },
            undoNotificationsEnabled: true as boolean | undefined,
            weekStart: 'sunday',
        },
        tasks: [] as Task[],
        updateTask: vi.fn<(id: string, updates: Partial<Task>) => Promise<{ success: boolean }>>(
            async () => ({ success: true })
        ),
    };

    return { taskStoreState };
});

vi.mock('@mindwtr/core', async () => {
    const actual = await vi.importActual<typeof import('@mindwtr/core')>('@mindwtr/core');
    const state = () => ({ ...storeMocks.taskStoreState, _allTasks: storeMocks.taskStoreState.tasks });
    const useTaskStore = Object.assign(
        (selector: (value: ReturnType<typeof state>) => unknown) => selector(state()),
        { getState: state, subscribe: vi.fn() },
    );

    return {
        ...actual,
        safeFormatDate: (value: Date | string) => (value instanceof Date ? value : new Date(value)).toISOString(),
        safeParseDate: (value: string) => new Date(value),
        safeParseDueDate: (value: string) => new Date(value),
        shallow: () => false,
        useTaskStore,
    };
});

vi.mock('../../lib/external-calendar-events', () => ({
    fetchExternalCalendarEvents: vi.fn(async () => ({ calendars: [], events: [], warnings: [] })),
    summarizeExternalCalendarWarnings: () => null,
}));

const makeTask = (overrides: Partial<Task> = {}): Task => ({
    id: 'task-1',
    title: 'Task',
    status: 'next',
    tags: [],
    contexts: [],
    createdAt: '2026-04-01T00:00:00.000Z',
    updatedAt: '2026-04-01T00:00:00.000Z',
    ...overrides,
});

const renderCalendar = () => render(
    <LanguageProvider>
        <CalendarView />
    </LanguageProvider>
);

const flushCalendarEffects = async () => {
    await act(async () => {
        vi.advanceTimersByTime(0);
        await Promise.resolve();
        await Promise.resolve();
    });
};

const expandPlanningPanel = async () => {
    const expandButton = screen.queryByRole('button', { name: 'Expand planning panel' });
    if (!expandButton) return;
    await act(async () => {
        fireEvent.click(expandButton);
        await Promise.resolve();
    });
};

const createTaskDragDataTransfer = (taskId: string, itemKind?: 'scheduled' | 'deadline' | 'planning'): DataTransfer => {
    const values = new Map<string, string>();
    const types: string[] = [];
    const dataTransfer = {
        dropEffect: 'none' as DataTransfer['dropEffect'],
        effectAllowed: 'all' as DataTransfer['effectAllowed'],
        types,
        getData: vi.fn((type: string) => values.get(type) ?? ''),
        setData: vi.fn((type: string, value: string) => {
            values.set(type, value);
            if (!types.includes(type)) types.push(type);
        }),
    } as unknown as DataTransfer;
    setCalendarTaskDragData(dataTransfer, taskId, { itemKind });
    return dataTransfer;
};

describe('CalendarView planning panel: All day drops and width', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-04-03T14:48:00.000Z'));
        Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
            configurable: true,
            value: vi.fn(),
        });
        window.history.replaceState(null, '', '/');
        window.localStorage.clear();
        storeMocks.taskStoreState.tasks = [];
        storeMocks.taskStoreState.projects = [];
        storeMocks.taskStoreState.updateTask.mockClear();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('makes a timed calendar block an all-day task when it is dropped on the All day row', async () => {
        window.history.replaceState(null, '', '/?calendarView=week&calendarDate=2026-04-03');
        storeMocks.taskStoreState.tasks = [
            makeTask({
                id: 'timed-to-all-day',
                title: 'Timed block',
                startTime: '2026-04-03T11:15:00',
            }),
        ];

        renderCalendar();
        await flushCalendarEffects();

        const allDayCell = document.querySelector('[data-calendar-all-day-drop-date="2026-04-04"]') as HTMLElement;
        expect(allDayCell).toBeTruthy();
        const dataTransfer = createTaskDragDataTransfer('timed-to-all-day', 'scheduled');
        await act(async () => {
            fireEvent.dragOver(allDayCell, { dataTransfer });
            await Promise.resolve();
        });
        expect(allDayCell).toHaveAttribute('data-drop-active', 'true');

        await act(async () => {
            fireEvent.drop(allDayCell, { dataTransfer });
            await Promise.resolve();
        });

        expect(allDayCell).not.toHaveAttribute('data-drop-active');
        expect(storeMocks.taskStoreState.updateTask).toHaveBeenCalledWith('timed-to-all-day', {
            startTime: '2026-04-04',
        });
    });

    it('plans a panel task for the whole day when it is dropped on the All day row, even if it had a time', async () => {
        window.history.replaceState(null, '', '/?calendarView=week&calendarDate=2026-04-03');
        storeMocks.taskStoreState.tasks = [
            makeTask({
                id: 'panel-to-all-day',
                title: 'Panel task with old time',
                startTime: '2026-04-01T10:00:00',
            }),
        ];

        renderCalendar();
        await flushCalendarEffects();
        await expandPlanningPanel();

        const allDayCell = document.querySelector('[data-calendar-all-day-drop-date="2026-04-04"]') as HTMLElement;
        expect(allDayCell).toBeTruthy();
        const dataTransfer = createTaskDragDataTransfer('panel-to-all-day', 'planning');
        await act(async () => {
            fireEvent.dragOver(allDayCell, { dataTransfer });
            fireEvent.drop(allDayCell, { dataTransfer });
            await Promise.resolve();
        });

        expect(storeMocks.taskStoreState.updateTask).toHaveBeenCalledWith('panel-to-all-day', {
            startTime: '2026-04-04',
        });
    });

    it('resizes the planning panel from the keyboard and remembers the width', async () => {
        renderCalendar();
        await flushCalendarEffects();
        await expandPlanningPanel();

        const handle = screen.getByRole('separator', { name: /Drag to change the panel width/ });
        expect(handle).toHaveAttribute('aria-valuenow', '352');

        await act(async () => {
            fireEvent.keyDown(handle, { key: 'ArrowLeft' });
            await Promise.resolve();
        });
        expect(handle).toHaveAttribute('aria-valuenow', '368');
        expect(window.localStorage.getItem('mindwtr.calendar.planningPanelWidth')).toBe('368');

        await act(async () => {
            fireEvent.keyDown(handle, { key: 'Home' });
            await Promise.resolve();
        });
        expect(handle).toHaveAttribute('aria-valuenow', '352');
        expect(window.localStorage.getItem('mindwtr.calendar.planningPanelWidth')).toBe('352');
    });
});
