import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
    ArrowRight,
    Calendar as CalendarIcon,
    CalendarX,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Clock,
    GripVertical,
    Timer,
} from 'lucide-react';
import {
    DEFAULT_AREA_COLOR,
    DEFAULT_FOCUS_SORT_BY,
    FOCUS_SORT_OPTIONS,
    TIME_ESTIMATE_FILTER_OPTIONS,
    formatTimeEstimateFilterLabel,
    formatTimeEstimateLabel,
    getContextColor,
    getProjectAccentColor,
    hasTimeComponent,
    safeParseDate,
    type MultiValueFilterMatchMode,
    type Project,
    type Task,
    type TaskEnergyLevel,
    type TaskPriority,
    type TimeEstimateFilterValue,
} from '@mindwtr/core';

import { cn } from '../../../lib/utils';
import { reportError } from '../../../lib/report-error';
import { showUndoToast } from '../../../lib/undo-registry';
import {
    getCalendarTaskDragTaskId,
    hasCalendarScheduledItemDragData,
    setCalendarTaskDragData,
} from '../../../lib/calendar-task-drag';
import { PriorityFlag } from '../../Task/PriorityFlag';
import { getUrgencyColor } from '../../Task/TaskItemDisplay';
import { MetadataBadge } from '../../ui/MetadataBadge';
import { AgendaFiltersPanel, type AgendaActiveFilterChip } from '../agenda/AgendaFiltersPanel';
import { GroupedTaskSectionHeader } from '../list/GroupedTaskSections';
import { FOCUS_AXES } from '../list/next-grouping';
import { ViewControls } from '../list/ViewControls';
import { useCalendarPlannerText, type CalendarPlannerTranslator } from './calendar-planner-i18n';
import { CalendarPlannerResizeHandle } from './calendar-planner-resize';
import {
    getCalendarPlannerQuickDays,
    type CalendarPlannerQuickDay,
    type CalendarPlannerScope,
} from './calendar-planner-model';
import { useCalendarPlanner } from './use-calendar-planner';
import type { DesktopCalendarController } from './useDesktopCalendarController';

type CalendarPlanningPanelController = Pick<
    DesktopCalendarController,
    | 'locale'
    | 'openTaskFromCalendar'
    | 'planTaskForDay'
    | 'resolveText'
    | 'scheduleError'
    | 'schedulePlanningTask'
    | 'selectedDate'
    | 't'
    | 'updateTask'
    | 'weekStartsOn'
>;

type CalendarPlanningPanelProps = {
    controller: CalendarPlanningPanelController;
    isCollapsed: boolean;
    onCollapsedChange: (collapsed: boolean) => void;
    onUnplanTask: (task: Task) => void;
    width?: number;
    onWidthChange?: (value: number) => void;
    onWidthReset?: () => void;
};

const PLANNER_SCOPES: CalendarPlannerScope[] = ['unplanned', 'all'];
const PRIORITY_OPTIONS: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];
const ENERGY_LEVEL_OPTIONS: TaskEnergyLevel[] = ['low', 'medium', 'high'];
const QUICK_ACTION_BUTTON = 'inline-flex h-6 items-center gap-1 rounded border border-border bg-card px-2 text-[11px] font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40';

type PlannerDateFormatters = {
    shortDay: (date: Date) => string;
    longDay: (date: Date) => string;
    planned: (value: string) => string | null;
};

function useDateFormatters(locale: string): PlannerDateFormatters {
    return useMemo(() => {
        const shortDay = (date: Date) => date.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'numeric' });
        const longDay = (date: Date) => date.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
        const planned = (value: string) => {
            const date = safeParseDate(value);
            if (!date) return null;
            if (!hasTimeComponent(value)) return shortDay(date);
            return `${shortDay(date)} ${date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`;
        };
        return { shortDay, longDay, planned };
    }, [locale]);
}

type PlannerTaskRowProps = {
    task: Task;
    project?: Project;
    projectColor?: string;
    prioritiesEnabled: boolean;
    timeEstimatesEnabled: boolean;
    theme?: string;
    quickDays: CalendarPlannerQuickDay[];
    selectedDate: Date | null;
    formatters: PlannerDateFormatters;
    tx: CalendarPlannerTranslator;
    t: (key: string) => string;
    scheduleLabel: string;
    onOpen: (task: Task) => void;
    onPlan: (task: Task, date: Date) => void;
    onSchedule: (taskId: string) => void;
    onUnplan: (task: Task) => void;
};

function PlannerTaskRow({
    task,
    project,
    projectColor,
    prioritiesEnabled,
    timeEstimatesEnabled,
    theme,
    quickDays,
    selectedDate,
    formatters,
    tx,
    t,
    scheduleLabel,
    onOpen,
    onPlan,
    onSchedule,
    onUnplan,
}: PlannerTaskRowProps) {
    const plannedLabel = task.startTime ? formatters.planned(task.startTime) : null;
    const dueDate = task.dueDate ? safeParseDate(task.dueDate) : null;
    const dueLabel = dueDate
        ? (hasTimeComponent(task.dueDate) ? formatters.planned(task.dueDate!) : formatters.shortDay(dueDate))
        : null;
    const contexts = (task.contexts ?? []).slice(0, 2);
    const estimateLabel = timeEstimatesEnabled && task.timeEstimate ? formatTimeEstimateLabel(task.timeEstimate, { t }) : null;
    const quickDayLabel = (day: CalendarPlannerQuickDay) => {
        if (day.id === 'today') return tx('quick:today');
        if (day.id === 'tomorrow') return tx('quick:tomorrow');
        return formatters.shortDay(day.date);
    };

    return (
        <div
            data-planning-task-id={task.id}
            draggable
            onDragStart={(event) => setCalendarTaskDragData(event.dataTransfer, task.id, { itemKind: 'planning' })}
            title={tx('row:drag')}
            className="group flex cursor-grab items-start gap-1.5 rounded-md px-1 py-1.5 hover:bg-muted/50 focus-within:bg-muted/50"
        >
            <GripVertical className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1">
                <button
                    type="button"
                    data-task-id={task.id}
                    onClick={() => onOpen(task)}
                    title={`${tx('row:open')}: ${task.title}`}
                    className="flex w-full min-w-0 items-center gap-1 rounded text-left text-sm font-medium text-foreground hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                    {prioritiesEnabled && task.priority && <PriorityFlag priority={task.priority} />}
                    <span className="truncate">{task.title}</span>
                </button>
                {(project || contexts.length > 0 || estimateLabel || dueLabel || plannedLabel) && (
                    <div className="flex flex-wrap items-center gap-1 text-xs">
                        {project && (
                            <MetadataBadge variant="project" label={project.title} dotColor={projectColor ?? DEFAULT_AREA_COLOR} />
                        )}
                        {contexts.map((context) => (
                            <MetadataBadge key={context} variant="context" label={context} dotColor={getContextColor(context, theme)} />
                        ))}
                        {estimateLabel && <MetadataBadge variant="estimate" icon={Timer} label={estimateLabel} />}
                        {dueLabel && (
                            <MetadataBadge
                                variant="info"
                                icon={CalendarIcon}
                                label={dueLabel}
                                ariaLabel={`${t('taskEdit.dueDateLabel')}: ${dueLabel}`}
                                className={getUrgencyColor(task)}
                            />
                        )}
                        {plannedLabel && (
                            <MetadataBadge
                                variant="info"
                                icon={ArrowRight}
                                label={plannedLabel}
                                ariaLabel={tx('row:planned', { date: plannedLabel })}
                                title={tx('row:planned', { date: plannedLabel })}
                            />
                        )}
                    </div>
                )}
                <div className="flex flex-wrap items-center gap-1 pt-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                    {quickDays.map((day) => (
                        <button
                            key={day.id}
                            type="button"
                            onClick={() => onPlan(task, day.date)}
                            title={tx('quick:planFor', { date: formatters.longDay(day.date) })}
                            aria-label={tx('quick:planFor', { date: formatters.longDay(day.date) })}
                            className={QUICK_ACTION_BUTTON}
                        >
                            {quickDayLabel(day)}
                        </button>
                    ))}
                    {selectedDate && (
                        <button
                            type="button"
                            onClick={() => onSchedule(task.id)}
                            title={tx('quick:schedule', { date: formatters.longDay(selectedDate) })}
                            aria-label={tx('quick:schedule', { date: formatters.longDay(selectedDate) })}
                            className={cn(QUICK_ACTION_BUTTON, 'border-primary/40 text-primary')}
                        >
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {scheduleLabel}
                        </button>
                    )}
                    {task.startTime && (
                        <button
                            type="button"
                            onClick={() => onUnplan(task)}
                            title={tx('quick:unplan')}
                            aria-label={tx('quick:unplan')}
                            className={cn(QUICK_ACTION_BUTTON, 'px-1.5 text-muted-foreground')}
                        >
                            <CalendarX className="h-3 w-3" aria-hidden="true" />
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

export function CalendarPlanningPanel({
    controller,
    isCollapsed,
    onCollapsedChange,
    onUnplanTask,
    width,
    onWidthChange,
    onWidthReset,
}: CalendarPlanningPanelProps) {
    const {
        locale,
        openTaskFromCalendar,
        planTaskForDay,
        resolveText,
        scheduleError,
        schedulePlanningTask,
        selectedDate,
        t,
        updateTask,
        weekStartsOn,
    } = controller;
    const tx = useCalendarPlannerText();
    const collapseLabel = tx('panel:collapse');
    const expandLabel = tx('panel:expand');

    if (isCollapsed) {
        return (
            <aside className="rounded-lg border border-border bg-card p-2 shadow-sm">
                <button
                    type="button"
                    onClick={() => onCollapsedChange(false)}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 xl:h-full xl:min-h-10"
                    aria-label={expandLabel}
                    title={expandLabel}
                >
                    <span className="text-sm font-medium xl:hidden">{tx('panel:title')}</span>
                    <ChevronDown className="h-4 w-4 xl:hidden" aria-hidden="true" />
                    <ChevronLeft className="hidden h-4 w-4 xl:block" aria-hidden="true" />
                </button>
            </aside>
        );
    }

    return (
        <ExpandedPlanningPanel
            collapseLabel={collapseLabel}
            locale={locale}
            onCollapse={() => onCollapsedChange(true)}
            onOpenTask={openTaskFromCalendar}
            onSchedule={schedulePlanningTask}
            onUnplanTask={onUnplanTask}
            planTaskForDay={planTaskForDay}
            resolveText={resolveText}
            scheduleError={scheduleError}
            selectedDate={selectedDate}
            t={t}
            tx={tx}
            updateTask={updateTask}
            weekStartsOn={weekStartsOn}
            width={width}
            onWidthChange={onWidthChange}
            onWidthReset={onWidthReset}
        />
    );
}

type ExpandedPlanningPanelProps = {
    collapseLabel: string;
    locale: string;
    onCollapse: () => void;
    onOpenTask: (task: Task) => void;
    onSchedule: (taskId: string) => void;
    onUnplanTask: (task: Task) => void;
    planTaskForDay: CalendarPlanningPanelController['planTaskForDay'];
    resolveText: (key: string, fallback: string) => string;
    scheduleError: string | null;
    selectedDate: Date | null;
    t: (key: string) => string;
    tx: CalendarPlannerTranslator;
    updateTask: CalendarPlanningPanelController['updateTask'];
    weekStartsOn: number;
    width?: number;
    onWidthChange?: (value: number) => void;
    onWidthReset?: () => void;
};

function ExpandedPlanningPanel({
    collapseLabel,
    locale,
    onCollapse,
    onOpenTask,
    onSchedule,
    onUnplanTask,
    planTaskForDay,
    resolveText,
    scheduleError,
    selectedDate,
    t,
    tx,
    updateTask,
    weekStartsOn,
    width,
    onWidthChange,
    onWidthReset,
}: ExpandedPlanningPanelProps) {
    const planner = useCalendarPlanner({ t });
    const {
        filterSelections,
        groupCollapse,
        groups,
        metadataFilterVisibility,
        visibleTasks,
    } = planner;
    const formatters = useDateFormatters(locale);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [isDropTarget, setIsDropTarget] = useState(false);
    const dragDepthRef = useRef(0);
    const quickDays = getCalendarPlannerQuickDays(new Date(), weekStartsOn);
    const scheduleLabel = resolveText('calendar.scheduleAction', 'Schedule');

    const activeFilterChips = useMemo<AgendaActiveFilterChip[]>(() => (
        filterSelections.chips
            .filter((chip) => chip.id !== 'search')
            .map((chip) => ({ id: chip.id, label: chip.label, excluded: chip.excluded, onRemove: chip.onPress }))
    ), [filterSelections.chips]);

    const handlePlan = (task: Task, date: Date) => {
        const previousStartTime = task.startTime;
        void planTaskForDay(task.id, date).then((planned) => {
            if (!planned) return;
            showUndoToast(tx('toast:planned', { date: formatters.longDay(date) }), () => {
                void updateTask(task.id, { startTime: previousStartTime })
                    .catch((error) => reportError('Failed to undo calendar planning', error));
            }, t);
        });
    };

    useEffect(() => {
        if (!isDropTarget) return;
        const reset = () => {
            dragDepthRef.current = 0;
            setIsDropTarget(false);
        };
        window.addEventListener('dragend', reset);
        window.addEventListener('drop', reset);
        return () => {
            window.removeEventListener('dragend', reset);
            window.removeEventListener('drop', reset);
        };
    }, [isDropTarget]);

    const handleDragEnter = (event: DragEvent<HTMLElement>) => {
        if (!hasCalendarScheduledItemDragData(event.dataTransfer)) return;
        dragDepthRef.current += 1;
        setIsDropTarget(true);
    };
    const handleDragOver = (event: DragEvent<HTMLElement>) => {
        if (!hasCalendarScheduledItemDragData(event.dataTransfer)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        if (!isDropTarget) setIsDropTarget(true);
    };
    const handleDragLeave = (event: DragEvent<HTMLElement>) => {
        if (!hasCalendarScheduledItemDragData(event.dataTransfer)) return;
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setIsDropTarget(false);
    };
    const handleDrop = (event: DragEvent<HTMLElement>) => {
        dragDepthRef.current = 0;
        setIsDropTarget(false);
        if (!hasCalendarScheduledItemDragData(event.dataTransfer)) return;
        const taskId = getCalendarTaskDragTaskId(event.dataTransfer);
        if (!taskId) return;
        event.preventDefault();
        event.stopPropagation();
        const task = planner.getTaskById(taskId);
        if (task?.startTime) onUnplanTask(task);
    };

    const renderRow = (task: Task) => {
        const project = task.projectId ? planner.projectMap.get(task.projectId) : undefined;
        return (
            <PlannerTaskRow
                key={task.id}
                task={task}
                project={project}
                projectColor={project ? getProjectAccentColor(project, planner.areaById, planner.theme) : undefined}
                prioritiesEnabled={planner.prioritiesEnabled}
                timeEstimatesEnabled={planner.timeEstimatesEnabled}
                theme={planner.theme}
                quickDays={quickDays}
                selectedDate={selectedDate}
                formatters={formatters}
                tx={tx}
                t={t}
                scheduleLabel={scheduleLabel}
                onOpen={onOpenTask}
                onPlan={handlePlan}
                onSchedule={onSchedule}
                onUnplan={onUnplanTask}
            />
        );
    };

    const emptyMessage = planner.scopeTaskCount === 0
        ? tx(planner.scope === 'all' ? 'empty:all' : 'empty:unplanned')
        : tx('empty:filtered');

    return (
        <aside
            aria-label={tx('panel:title')}
            data-calendar-planner
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={cn(
                'relative flex min-h-0 flex-col gap-3 rounded-lg border border-border bg-card p-3 shadow-sm',
                'xl:sticky xl:top-4 xl:max-h-[calc(100vh-7rem)] xl:self-start',
            )}
        >
            {width !== undefined && onWidthChange && onWidthReset && (
                <CalendarPlannerResizeHandle
                    width={width}
                    label={tx('panel:resize')}
                    onWidthChange={onWidthChange}
                    onReset={onWidthReset}
                />
            )}
            {isDropTarget && (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-card/90 p-4 text-center text-sm font-medium text-primary">
                    {tx('panel:dropToUnplan')}
                </div>
            )}
            <div className="flex items-center justify-between gap-2">
                <h3 className="min-w-0 truncate text-sm font-semibold text-foreground">
                    {tx('panel:title')}
                    <span className="ml-1 font-normal text-muted-foreground">({visibleTasks.length})</span>
                </h3>
                <button
                    type="button"
                    onClick={onCollapse}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    aria-label={collapseLabel}
                    title={collapseLabel}
                >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
            </div>

            <div role="group" aria-label={tx('scope:label')} className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1">
                {PLANNER_SCOPES.map((scope) => {
                    const active = planner.scope === scope;
                    const label = tx(scope === 'all' ? 'scope:all' : 'scope:unplanned');
                    return (
                        <button
                            key={scope}
                            type="button"
                            aria-pressed={active}
                            onClick={() => planner.setScope(scope)}
                            title={tx(scope === 'all' ? 'scope:allHint' : 'scope:unplannedHint')}
                            className={cn(
                                'min-w-0 truncate rounded px-2 py-1 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-primary/40',
                                active ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                            )}
                        >
                            {label} ({planner.counts[scope]})
                        </button>
                    );
                })}
            </div>

            <AgendaFiltersPanel
                anyDateRange={filterSelections.anyDateRange}
                onAnyDateRangeChange={filterSelections.setAnyDateRange}
                allTokens={planner.allTokens}
                activeFilterChips={activeFilterChips}
                canSaveFilter={false}
                contextMatchMode={filterSelections.criteria.contextMatchMode ?? 'all'}
                contextMatchModeLabels={{
                    title: resolveText('filters.contextMatchMode', 'Context match'),
                    any: resolveText('filters.matchAny', 'Any'),
                    all: resolveText('common.all', 'All'),
                }}
                tagMatchMode={filterSelections.criteria.tagMatchMode ?? 'all'}
                tagMatchModeLabels={{
                    title: resolveText('filters.tagMatchMode', 'Tag match'),
                    any: resolveText('filters.matchAny', 'Any'),
                    all: resolveText('common.all', 'All'),
                }}
                energyLevelOptions={ENERGY_LEVEL_OPTIONS}
                formatEstimate={(value: TimeEstimateFilterValue) => formatTimeEstimateFilterLabel(value, { t })}
                hasFilters={filterSelections.activeCount > 0}
                locationFilter={filterSelections.locationQuery}
                showEnergyLevelFilters={metadataFilterVisibility.energyLevel}
                showLocationFilter={metadataFilterVisibility.location}
                onClearFilters={filterSelections.clear}
                onLocationChange={filterSelections.setLocation}
                onSaveFilter={() => undefined}
                onContextMatchModeChange={(mode: MultiValueFilterMatchMode) => filterSelections.setMatchMode('context', mode)}
                onTagMatchModeChange={(mode: MultiValueFilterMatchMode) => filterSelections.setMatchMode('tag', mode)}
                onSearchChange={filterSelections.setSearchQuery}
                onToggleEnergy={filterSelections.toggleEnergyLevel}
                onToggleFiltersOpen={() => setFiltersOpen((open) => !open)}
                onToggleProject={filterSelections.cycleProject}
                onTogglePriority={filterSelections.togglePriority}
                onToggleTime={filterSelections.toggleTimeEstimate}
                onToggleToken={filterSelections.toggleToken}
                showPriorityFilters={metadataFilterVisibility.priority}
                projectOptions={planner.projectOptions}
                priorityOptions={PRIORITY_OPTIONS}
                searchQuery={filterSelections.searchQuery}
                saveFilterLabel={resolveText('savedFilters.save', 'Save')}
                selectedEnergyLevels={filterSelections.energyLevels}
                selectedProjects={filterSelections.projects}
                excludedProjects={filterSelections.excludedProjects}
                selectedPriorities={filterSelections.priorities}
                selectedTimeEstimates={filterSelections.timeEstimates}
                selectedTokens={filterSelections.tokens}
                excludedTokens={filterSelections.excludedTokens}
                excludedStateLabel={resolveText('filters.excluded', 'Excluded')}
                showNoProjectOption={planner.showNoProjectOption}
                showFiltersPanel={filtersOpen}
                t={t}
                timeEstimateOptions={TIME_ESTIMATE_FILTER_OPTIONS}
                showTimeEstimateFilters={metadataFilterVisibility.timeEstimate}
            />

            {planner.savedFocusFilters.length > 0 && (
                <div role="group" aria-label={tx('savedFilters:label')} className="flex flex-wrap items-center gap-1.5">
                    {planner.savedFocusFilters.map((filter) => {
                        const active = filterSelections.activeSavedFilterId === filter.id;
                        return (
                            <button
                                key={filter.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => planner.toggleSavedFilter(filter)}
                                className={cn(
                                    'inline-flex max-w-[11rem] items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-primary/40',
                                    active
                                        ? 'border-primary bg-primary text-primary-foreground'
                                        : 'border-border bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground',
                                )}
                            >
                                {filter.icon && <span aria-hidden="true">{filter.icon}</span>}
                                <span className="truncate">{filter.name}</span>
                            </button>
                        );
                    })}
                </div>
            )}

            <ViewControls
                sortBy={planner.effectiveSortBy}
                defaultSortBy={DEFAULT_FOCUS_SORT_BY}
                sortByOptions={FOCUS_SORT_OPTIONS}
                onChangeSortBy={planner.setSortBy}
                groupBy={planner.effectiveGroupBy}
                defaultGroupBy="none"
                groupByOptions={FOCUS_AXES}
                onChangeGroupBy={planner.setGroupBy}
                t={t}
            />

            {scheduleError && (
                <div className="rounded-md bg-destructive/10 px-2 py-1.5 text-xs text-destructive">
                    {scheduleError}
                </div>
            )}

            <div className="-mx-1 max-h-[32rem] min-h-0 flex-1 overflow-y-auto px-1 xl:max-h-none">
                {visibleTasks.length === 0 ? (
                    <p className="py-2 text-sm text-muted-foreground">{emptyMessage}</p>
                ) : groupCollapse.isGrouping ? (
                    <div className="space-y-1">
                        {groups.map((group, groupIndex) => {
                            const collapsed = groupCollapse.collapsedGroupIds.has(group.id);
                            const sectionId = groupCollapse.getSectionDomId(group, groupIndex);
                            return (
                                <section key={group.id}>
                                    <GroupedTaskSectionHeader
                                        group={group}
                                        collapsed={collapsed}
                                        controlsId={sectionId}
                                        onToggleGroup={groupCollapse.toggleGroup}
                                        className="px-1"
                                    />
                                    {!collapsed && (
                                        <div id={sectionId} className="divide-y divide-border/40">
                                            {group.tasks.map(renderRow)}
                                        </div>
                                    )}
                                </section>
                            );
                        })}
                    </div>
                ) : (
                    <div className="divide-y divide-border/40">
                        {visibleTasks.map(renderRow)}
                    </div>
                )}
            </div>

            <p className="text-xs text-muted-foreground">{tx('panel:hint')}</p>
        </aside>
    );
}
