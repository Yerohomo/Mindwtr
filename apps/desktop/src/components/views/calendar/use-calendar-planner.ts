import { useCallback, useMemo } from 'react';
import {
    compareProjectsByOrder,
    getProjectAccentColor,
    getTaskMetadataFilterVisibility,
    getUsedTaskTokens,
    resolveFeatureFlags,
    resolveTaskPerspectiveForFeatures,
    selectFocusSavedFilters,
    shallow,
    useTaskStore,
    type SavedFilter,
    type SortField,
    type Task,
} from '@mindwtr/core';
import { useTaskFilterSelections } from '@mindwtr/core/task-filter-selections';

import { useLocalDayKey } from '../../../hooks/useLocalDayKey';
import { usePersistedViewState } from '../../../hooks/usePersistedViewState';
import { useAreaVisibility } from '../../../hooks/useVisibleTaskContext';
import type { AgendaProjectFilterOption } from '../agenda/AgendaFiltersPanel';
import { FOCUS_AXES, groupTasks, sanitizeAxis, type CollapsedGroups, type NextGroupBy } from '../list/next-grouping';
import { useTaskGroupCollapse } from '../list/useTaskGroupCollapse';
import {
    CALENDAR_PLANNER_VIEW_STATE_KEY,
    DEFAULT_CALENDAR_PLANNER_VIEW_STATE,
    filterCalendarPlannerTasks,
    getCalendarPlannerScopeTasks,
    sanitizeCalendarPlannerViewState,
    sortCalendarPlannerTasks,
    type CalendarPlannerScope,
} from './calendar-planner-model';

export function useCalendarPlanner({ t }: { t: (key: string) => string }) {
    const { tasks, projects, areas, settings, getDerivedState } = useTaskStore(
        (state) => ({
            tasks: state.tasks,
            projects: state.projects,
            areas: state.areas,
            settings: state.settings,
            getDerivedState: state.getDerivedState,
        }),
        shallow,
    );
    const { projectMap } = getDerivedState();
    const { areaById, resolvedAreaFilter } = useAreaVisibility();
    const localDayKey = useLocalDayKey();
    const [viewState, setViewState] = usePersistedViewState(
        CALENDAR_PLANNER_VIEW_STATE_KEY,
        DEFAULT_CALENDAR_PLANNER_VIEW_STATE,
        sanitizeCalendarPlannerViewState,
    );
    const { priorities: prioritiesEnabled, timeEstimates: timeEstimatesEnabled } = resolveFeatureFlags(settings);
    const theme = settings?.theme;

    const visibility = useMemo(
        () => ({ areaById, projectById: projectMap, resolvedAreaFilter }),
        [areaById, projectMap, resolvedAreaFilter],
    );
    const scopeTasks = useMemo(() => {
        void localDayKey;
        return getCalendarPlannerScopeTasks({ tasks, now: new Date(), visibility });
    }, [localDayKey, tasks, visibility]);
    const scope = viewState.scope;
    const baseTasks = scopeTasks[scope];

    const metadataFilterVisibility = useMemo(() => getTaskMetadataFilterVisibility(baseTasks, {
        prioritiesEnabled,
        timeEstimatesEnabled,
    }), [baseTasks, prioritiesEnabled, timeEstimatesEnabled]);
    const allTokens = useMemo(() => getUsedTaskTokens(
        baseTasks,
        (task) => [...(task.contexts || []), ...(task.tags || [])],
        { includeAncestors: true },
    ), [baseTasks]);
    const projectOptions = useMemo<AgendaProjectFilterOption[]>(() => {
        const usedProjectIds = new Set(
            baseTasks
                .map((task) => task.projectId)
                .filter((projectId): projectId is string => Boolean(projectId)),
        );
        return [...projects]
            .filter((project) => !project.deletedAt && project.status !== 'archived' && usedProjectIds.has(project.id))
            .sort(compareProjectsByOrder)
            .map((project) => ({
                id: project.id,
                title: project.title,
                dotColor: getProjectAccentColor(project, areaById, theme),
            }));
    }, [areaById, baseTasks, projects, theme]);
    const showNoProjectOption = baseTasks.some((task) => !task.projectId);

    const savedFocusFilters = useMemo(() => selectFocusSavedFilters(settings?.savedFilters), [settings?.savedFilters]);
    const getProjectLabel = useCallback((projectId: string) => projectMap.get(projectId)?.title, [projectMap]);
    const filterSelections = useTaskFilterSelections({
        view: 'focus',
        t,
        visibility: metadataFilterVisibility,
        savedFilters: savedFocusFilters,
        rawSavedFilters: settings?.savedFilters,
        getProjectLabel,
    });
    const { activeSavedFilter, unbindSaved, applySaved, clear: clearFilters } = filterSelections;

    const { effectiveSortBy, effectiveGroupBy } = resolveTaskPerspectiveForFeatures({
        sortBy: activeSavedFilter?.sortBy ?? viewState.sortBy,
        groupBy: sanitizeAxis(FOCUS_AXES, activeSavedFilter?.groupBy ?? viewState.groupBy, 'none'),
        settings,
        hasActiveFilters: filterSelections.hasActive,
        hasCurrentCriteria: filterSelections.hasCurrentCriteria,
        activeSavedFilterId: filterSelections.activeSavedFilterId,
    });

    const visibleTasks = useMemo(() => {
        void localDayKey;
        const now = new Date();
        const filtered = filterCalendarPlannerTasks(baseTasks, {
            criteria: filterSelections.criteria,
            searchQuery: filterSelections.searchQuery,
            projects,
            now,
        });
        return sortCalendarPlannerTasks(filtered, {
            sortBy: effectiveSortBy,
            now,
            prioritizeByPriority: prioritiesEnabled,
            projects,
            sortOrder: activeSavedFilter?.sortOrder,
        });
    }, [
        activeSavedFilter?.sortOrder,
        baseTasks,
        effectiveSortBy,
        filterSelections.criteria,
        filterSelections.searchQuery,
        localDayKey,
        prioritiesEnabled,
        projects,
    ]);

    const groups = useMemo(
        () => groupTasks(effectiveGroupBy, { tasks: visibleTasks, areas, projectMap, t, theme }),
        [areas, effectiveGroupBy, projectMap, t, theme, visibleTasks],
    );
    const setCollapsedGroups = useCallback((
        updater: (current: CollapsedGroups<NextGroupBy>) => CollapsedGroups<NextGroupBy>,
    ) => {
        setViewState((current) => ({ ...current, collapsedGroups: updater(current.collapsedGroups) }));
    }, [setViewState]);
    const groupCollapse = useTaskGroupCollapse({
        axis: effectiveGroupBy,
        groups,
        tasks: visibleTasks,
        idPrefix: 'calendar-planner-group',
        collapsedGroups: viewState.collapsedGroups,
        setCollapsedGroups,
    });

    const setScope = useCallback((next: CalendarPlannerScope) => {
        setViewState((current) => (current.scope === next ? current : { ...current, scope: next }));
    }, [setViewState]);
    const setSortBy = useCallback((next: SortField) => {
        unbindSaved();
        setViewState((current) => ({ ...current, sortBy: next }));
    }, [setViewState, unbindSaved]);
    const setGroupBy = useCallback((next: NextGroupBy) => {
        unbindSaved();
        setViewState((current) => ({ ...current, groupBy: next }));
    }, [setViewState, unbindSaved]);
    const toggleSavedFilter = useCallback((filter: SavedFilter) => {
        if (filterSelections.activeSavedFilterId === filter.id) {
            clearFilters();
            return;
        }
        applySaved(filter);
    }, [applySaved, clearFilters, filterSelections.activeSavedFilterId]);

    const getTaskById = useCallback(
        (taskId: string): Task | undefined => tasks.find((task) => task.id === taskId),
        [tasks],
    );

    return {
        allTokens,
        areaById,
        counts: { unplanned: scopeTasks.unplanned.length, all: scopeTasks.all.length },
        effectiveGroupBy,
        effectiveSortBy,
        filterSelections,
        getTaskById,
        groupCollapse,
        groups,
        metadataFilterVisibility,
        prioritiesEnabled,
        projectMap,
        projectOptions,
        savedFocusFilters,
        scope,
        scopeTaskCount: baseTasks.length,
        setGroupBy,
        setScope,
        setSortBy,
        showNoProjectOption,
        theme,
        timeEstimatesEnabled,
        toggleSavedFilter,
        visibleTasks,
    };
}

export type CalendarPlanner = ReturnType<typeof useCalendarPlanner>;
