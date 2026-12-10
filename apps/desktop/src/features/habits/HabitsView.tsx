import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
    AlertCircle,
    Archive,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    History,
    Pencil,
    Plus,
    RotateCcw,
    Trash2,
    X,
} from 'lucide-react';
import { ConfirmModal } from '../../components/ConfirmModal';
import { Markdown } from '../../components/Markdown';
import { AreaColorPicker } from '../../components/views/projects/AreaColorPicker';
import { cn } from '../../lib/utils';
import { isoWeekday, monthDates, shiftMonth } from './habits-dates';
import {
    BACKLOG_DAYS,
    findSlot,
    getBacklogSlots,
    getEffectiveVersion,
    getMonthRows,
    getSlotTitle,
    isHabitActive,
    sortHabits,
    type MonthCellKind,
} from './habits-logic';
import { DEFAULT_BUILDING_FRAME_COLOR, type Habit, type HabitVersion } from './habits-model';
import { habitsActions, useEnsureHabitsLoaded, useHabitsStore, useHabitsToday } from './habits-store';
import { useHabitsText, type HabitsTranslator } from './habits-i18n';
import { HabitEditorDialog } from './HabitEditorDialog';
import {
    buildingFrameClass,
    buildingFrameStyle,
    HabitColorDot,
    HabitSlotDetails,
    HabitStatusButtons,
    useBuildingFrameColor,
} from './HabitSlotControls';
import { SortableItem, SortableList } from './HabitSortable';

const cardClass = 'rounded-xl border border-border bg-card p-4';
const smallButtonClass = 'inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/50 px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground';
const iconButtonClass = 'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent';

const CELL_CLASSES: Record<MonthCellKind, string> = {
    done: 'bg-success',
    missed: 'bg-destructive',
    no_chance: 'bg-muted-foreground/50',
    unmarked: 'border border-dashed border-muted-foreground/60',
    future: 'border border-border',
    none: 'bg-muted/40',
};

const LEGEND: MonthCellKind[] = ['done', 'missed', 'no_chance', 'unmarked', 'none'];

type Selection = { habitId: string; sessionId: string; date: string };

type PendingConfirm =
    | { kind: 'archive'; habit: Habit }
    | { kind: 'delete'; habit: Habit }
    | { kind: 'deleteVersion'; habit: Habit; version: HabitVersion };

function describeVersion(version: HabitVersion, weekdayShort: string[], tx: HabitsTranslator): string[] {
    return version.sessions.map((session) => {
        const head = [session.label, session.time].filter(Boolean).join(' ');
        const variants = session.variants.map((variant) => {
            const days = variant.days.length === 7 ? '' : `${variant.days.map((day) => weekdayShort[day - 1]).join(', ')}: `;
            const items = variant.items.map((item) => item.title).join(', ');
            return `${days}${items || tx('details:noItems')}`;
        });
        return head ? `${head} — ${variants.join(' | ')}` : variants.join(' | ');
    });
}

function MonthGrid({
    year,
    month,
    today,
    selection,
    onSelect,
}: {
    year: number;
    month: number;
    today: string;
    selection: Selection | null;
    onSelect: (selection: Selection) => void;
}) {
    const { tx, weekdayShort, formatDate } = useHabitsText();
    const data = useHabitsStore((state) => state.data);
    const frameColor = useBuildingFrameColor();
    const rows = useMemo(() => getMonthRows(data, year, month, today), [data, year, month, today]);
    const dates = monthDates(year, month);

    if (rows.length === 0) {
        return <p className="py-6 text-center text-sm text-muted-foreground">{tx('view:monthEmpty')}</p>;
    }

    const gridStyle = { gridTemplateColumns: `minmax(8rem, 13rem) repeat(${dates.length}, minmax(1.15rem, 1fr))` };

    return (
        <div className="overflow-x-auto pb-1">
            <div className="grid min-w-[44rem] items-center gap-[3px]" style={gridStyle} role="grid">
                <div />
                {dates.map((date) => {
                    const weekday = isoWeekday(date);
                    return (
                        <div
                            key={date}
                            className={cn(
                                'rounded py-0.5 text-center text-[11px] leading-tight text-muted-foreground',
                                weekday >= 6 && 'bg-muted/50',
                                date === today && 'font-semibold text-primary',
                            )}
                        >
                            <div>{Number(date.slice(8))}</div>
                            <div className="text-[10px]">{weekdayShort[weekday - 1].slice(0, 2)}</div>
                        </div>
                    );
                })}
                {rows.map((row) => (
                    <div key={row.key} className="contents" role="row">
                        <div
                            className={cn('mr-2 flex min-w-0 items-center gap-1.5 px-1 text-sm', buildingFrameClass)}
                            style={buildingFrameStyle(row.habit.building, frameColor)}
                            title={row.title}
                        >
                            <HabitColorDot color={row.habit.color} />
                            <span className={cn('truncate', !isHabitActive(row.habit, today) && 'text-muted-foreground')}>{row.title}</span>
                        </div>
                        {row.cells.map((cell) => {
                            const selected = selection?.habitId === row.habit.id
                                && selection.sessionId === row.sessionId
                                && selection.date === cell.date;
                            const label = `${formatDate(cell.date)} · ${tx(`status:${cell.kind}`)}`;
                            const note = cell.slot?.entry?.note;
                            return (
                                <button
                                    key={cell.date}
                                    type="button"
                                    role="gridcell"
                                    disabled={cell.kind === 'none'}
                                    aria-label={`${row.title}, ${label}`}
                                    aria-selected={selected}
                                    title={note ? `${label}\n${note}` : label}
                                    onClick={() => onSelect({ habitId: row.habit.id, sessionId: row.sessionId, date: cell.date })}
                                    className={cn(
                                        'flex aspect-square w-full items-center justify-center rounded-[4px] transition-shadow',
                                        CELL_CLASSES[cell.kind],
                                        cell.kind !== 'none' && 'hover:ring-2 hover:ring-primary/40',
                                        selected && 'ring-2 ring-primary',
                                    )}
                                >
                                    {note && <span className="h-1 w-1 rounded-full bg-background" aria-hidden="true" />}
                                </button>
                            );
                        })}
                    </div>
                ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {LEGEND.map((kind) => (
                    <span key={kind} className="inline-flex items-center gap-1.5">
                        <span className={cn('inline-block h-3 w-3 rounded-[3px]', CELL_CLASSES[kind])} />
                        {tx(`status:${kind}`)}
                    </span>
                ))}
            </div>
        </div>
    );
}

function SelectionDetails({ selection, today, onClose }: { selection: Selection; today: string; onClose: () => void }) {
    const { tx, formatDate } = useHabitsText();
    const data = useHabitsStore((state) => state.data);
    const slot = useMemo(
        () => findSlot(data, selection.habitId, selection.sessionId, selection.date),
        [data, selection.habitId, selection.sessionId, selection.date],
    );
    const isFuture = selection.date > today;
    return (
        <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    <p className="font-medium">{slot ? getSlotTitle(slot.habit, slot.session, slot.version) : '—'}</p>
                    <p className="text-xs text-muted-foreground">{formatDate(selection.date)}</p>
                </div>
                {slot && !isFuture && <HabitStatusButtons slot={slot} size="md" />}
                <button type="button" onClick={onClose} aria-label={tx('view:dismiss')} className={iconButtonClass}>
                    <X className="h-4 w-4" />
                </button>
            </div>
            {!slot && <p className="text-sm text-muted-foreground">{tx('details:notPlanned')}</p>}
            {slot && isFuture && (
                <>
                    <p className="text-xs text-muted-foreground">{tx('details:futureDay')}</p>
                    <p className="text-xs text-muted-foreground">{tx('details:version', { date: formatDate(slot.version.validFrom) })}</p>
                    {slot.variant.items.length > 0 && (
                        <ul className="list-disc space-y-0.5 pl-5 text-sm">
                            {slot.variant.items.map((item) => <li key={item.id}>{item.title}</li>)}
                        </ul>
                    )}
                </>
            )}
            {slot && !isFuture && <HabitSlotDetails slot={slot} showVersion />}
        </div>
    );
}

function BacklogCard({ today }: { today: string }) {
    const { tx, formatShortDay } = useHabitsText();
    const data = useHabitsStore((state) => state.data);
    const frameColor = useBuildingFrameColor();
    const backlog = useMemo(() => getBacklogSlots(data, today), [data, today]);
    if (backlog.length === 0) return null;
    return (
        <section className={cn(cardClass, 'border-warning/40 bg-warning/5')}>
            <div className="mb-2 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-warning" aria-hidden="true" />
                <h3 className="font-semibold">{tx('backlog:title', { count: backlog.length })}</h3>
                <span className="text-xs text-muted-foreground">{tx('backlog:hint', { days: BACKLOG_DAYS })}</span>
            </div>
            <ul>
                {backlog.map((slot) => (
                    <li
                        key={slot.key}
                        className={cn('my-0.5 flex items-center gap-2 px-1.5 py-1 text-sm', buildingFrameClass)}
                        style={buildingFrameStyle(slot.habit.building, frameColor)}
                    >
                        <HabitColorDot color={slot.habit.color} />
                        <span className="w-24 shrink-0 text-xs text-muted-foreground">{formatShortDay(slot.date)}</span>
                        <span className="min-w-0 flex-1 truncate">{getSlotTitle(slot.habit, slot.session, slot.version)}</span>
                        <HabitStatusButtons slot={slot} />
                    </li>
                ))}
            </ul>
        </section>
    );
}

function HabitDescription({ markdown }: { markdown: string }) {
    const { tx } = useHabitsText();
    const contentRef = useRef<HTMLDivElement | null>(null);
    const [expanded, setExpanded] = useState(false);
    const [overflowing, setOverflowing] = useState(false);

    useLayoutEffect(() => {
        const element = contentRef.current;
        if (!element || expanded) return;
        const measure = () => setOverflowing(element.scrollHeight > element.clientHeight + 2);
        measure();
        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, [expanded, markdown]);

    return (
        <div className="ml-9 mt-1" data-habit-description>
            <div ref={contentRef} className={cn(!expanded && 'max-h-[4.5rem] overflow-hidden')}>
                <Markdown markdown={markdown} className="space-y-1 text-xs leading-relaxed text-muted-foreground" />
            </div>
            {(overflowing || expanded) && (
                <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setExpanded((value) => !value)}
                    className="mt-1 text-[11px] font-medium text-primary hover:underline"
                >
                    {expanded ? tx('description:less') : tx('description:more')}
                </button>
            )}
        </div>
    );
}

function HabitListItem({
    habit,
    today,
    frameColor,
    onEdit,
    onConfirm,
}: {
    habit: Habit;
    today: string;
    frameColor: string;
    onEdit: (habit: Habit) => void;
    onConfirm: (pending: PendingConfirm) => void;
}) {
    const { tx, formatDate, weekdayShort } = useHabitsText();
    const [showHistory, setShowHistory] = useState(false);
    const current = getEffectiveVersion(habit, today) ?? habit.versions[habit.versions.length - 1];
    const versions = [...habit.versions].reverse();
    return (
        <SortableItem
            as="li"
            id={habit.id}
            dragLabel={tx('drag:handle')}
            className={cn('my-1 bg-card px-1.5 py-1.5', buildingFrameClass)}
            style={buildingFrameStyle(habit.building, frameColor)}
        >
            {(handle) => (
                <>
                    <div className="flex items-center gap-2">
                        {handle}
                        <HabitColorDot color={habit.color} />
                        <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-2 font-medium">
                                <span className="truncate">{habit.name}</span>
                                {habit.building && (
                                    <span
                                        className="shrink-0 rounded-full border px-1.5 text-[11px] font-normal"
                                        style={{ borderColor: frameColor, color: frameColor }}
                                    >
                                        {tx('habit:building')}
                                    </span>
                                )}
                            </p>
                            {current && (
                                <p className="text-xs text-muted-foreground">
                                    {tx('habit:since', { date: formatDate(current.validFrom) })}
                                    {current.sessions.length > 1 && ` · ${tx('habit:sessions', { count: current.sessions.length })}`}
                                </p>
                            )}
                        </div>
                        <button type="button" className={iconButtonClass} aria-expanded={showHistory} aria-label={tx('habit:history')} title={tx('habit:history')} onClick={() => setShowHistory((value) => !value)}>
                            <History className="h-4 w-4" />
                        </button>
                        <button type="button" className={iconButtonClass} aria-label={tx('habit:edit')} title={tx('habit:edit')} onClick={() => onEdit(habit)}>
                            <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" className={iconButtonClass} aria-label={tx('habit:archive')} title={tx('habit:archive')} onClick={() => onConfirm({ kind: 'archive', habit })}>
                            <Archive className="h-4 w-4" />
                        </button>
                    </div>
                    {habit.description && <HabitDescription markdown={habit.description} />}
                    {showHistory && (
                        <ol className="ml-9 mt-2 space-y-2 border-l border-border pl-3">
                            {versions.map((version) => (
                                <li key={version.id} className="text-sm">
                                    <div className="flex items-center gap-2">
                                        <span className={cn('font-medium', version.id === current?.id && 'text-primary')}>
                                            {formatDate(version.validFrom)}
                                        </span>
                                        {habit.versions.length > 1 && (
                                            <button
                                                type="button"
                                                className={cn(iconButtonClass, 'h-6 w-6')}
                                                aria-label={tx('habit:deleteVersion')}
                                                title={tx('habit:deleteVersion')}
                                                onClick={() => onConfirm({ kind: 'deleteVersion', habit, version })}
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                    </div>
                                    <ul className="text-xs text-muted-foreground">
                                        {describeVersion(version, weekdayShort, tx).map((line, index) => <li key={index}>{line}</li>)}
                                    </ul>
                                </li>
                            ))}
                        </ol>
                    )}
                </>
            )}
        </SortableItem>
    );
}

export function HabitsView() {
    useEnsureHabitsLoaded();
    const today = useHabitsToday();
    const { tx, formatMonth } = useHabitsText();
    const data = useHabitsStore((state) => state.data);
    const loadState = useHabitsStore((state) => state.loadState);
    const loadError = useHabitsStore((state) => state.loadError);
    const loadWarning = useHabitsStore((state) => state.loadWarning);
    const saveError = useHabitsStore((state) => state.saveError);
    const frameColor = useBuildingFrameColor();
    const retryLoad = useHabitsStore((state) => state.retryLoad);
    const dismissLoadWarning = useHabitsStore((state) => state.dismissLoadWarning);

    const [month, setMonth] = useState(() => ({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) }));
    const [selection, setSelection] = useState<Selection | null>(null);
    const [editing, setEditing] = useState<{ habit?: Habit } | null>(null);
    const [showArchived, setShowArchived] = useState(false);
    const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

    const sorted = sortHabits(data.habits);
    const active = sorted.filter((habit) => isHabitActive(habit, today));
    const archived = sorted.filter((habit) => !isHabitActive(habit, today));
    const ready = loadState === 'ready';

    const confirmTexts = pendingConfirm && {
        archive: { title: tx('habit:archiveConfirmTitle'), description: tx('habit:archiveConfirmText'), label: tx('habit:archive'), destructive: false },
        delete: { title: tx('habit:deleteConfirmTitle'), description: tx('habit:deleteConfirmText'), label: tx('habit:delete'), destructive: true },
        deleteVersion: { title: tx('habit:deleteVersionConfirmTitle'), description: tx('habit:deleteVersionConfirmText'), label: tx('habit:deleteVersion'), destructive: true },
    }[pendingConfirm.kind];

    const handleConfirm = () => {
        if (!pendingConfirm) return;
        if (pendingConfirm.kind === 'archive') habitsActions.archive(pendingConfirm.habit.id, today);
        if (pendingConfirm.kind === 'delete') habitsActions.deletePermanently(pendingConfirm.habit.id);
        if (pendingConfirm.kind === 'deleteVersion') habitsActions.deleteVersion(pendingConfirm.habit.id, pendingConfirm.version.id);
        setPendingConfirm(null);
    };

    const goToMonth = (delta: number) => {
        setMonth((current) => shiftMonth(current.year, current.month, delta));
        setSelection(null);
    };

    return (
        <div className="space-y-4 pb-10" data-habits-view>
            <header className="flex flex-wrap items-center gap-2">
                <h2 className="mr-auto text-2xl font-bold">{tx('view:title')}</h2>
                <button
                    type="button"
                    onClick={() => setEditing({})}
                    disabled={!ready}
                    className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                    <Plus className="h-4 w-4" />
                    {tx('view:newHabit')}
                </button>
            </header>

            {loadState === 'error' && (
                <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    <span className="flex-1">{tx('view:loadError')} {loadError}</span>
                    <button type="button" className="underline" onClick={() => { void retryLoad(); }}>{tx('view:retry')}</button>
                </div>
            )}
            {saveError && (
                <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {tx('view:saveError', { message: saveError })}
                </div>
            )}
            {loadWarning && (
                <div role="status" className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
                    <span className="flex-1">{tx(`view:warning:${loadWarning}`)}</span>
                    <button type="button" className="underline" onClick={dismissLoadWarning}>{tx('view:dismiss')}</button>
                </div>
            )}

            {ready && data.habits.length === 0 && (
                <div className={cn(cardClass, 'text-center text-sm text-muted-foreground')}>{tx('view:empty')}</div>
            )}

            {ready && <BacklogCard today={today} />}

            {ready && data.habits.length > 0 && (
                <section className={cardClass}>
                    <div className="mb-3 flex items-center gap-2">
                        <button type="button" className={iconButtonClass} aria-label={tx('view:prevMonth')} title={tx('view:prevMonth')} onClick={() => goToMonth(-1)}>
                            <ChevronLeft className="h-4 w-4" />
                        </button>
                        <h3 className="min-w-[10rem] text-center font-semibold capitalize">{formatMonth(month.year, month.month)}</h3>
                        <button type="button" className={iconButtonClass} aria-label={tx('view:nextMonth')} title={tx('view:nextMonth')} onClick={() => goToMonth(1)}>
                            <ChevronRight className="h-4 w-4" />
                        </button>
                        <button
                            type="button"
                            className={cn(smallButtonClass, 'ml-2 py-1 text-xs')}
                            onClick={() => {
                                setMonth({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) });
                                setSelection(null);
                            }}
                        >
                            {tx('view:today')}
                        </button>
                    </div>
                    <MonthGrid year={month.year} month={month.month} today={today} selection={selection} onSelect={setSelection} />
                    <div className="mt-3">
                        {selection ? (
                            <SelectionDetails selection={selection} today={today} onClose={() => setSelection(null)} />
                        ) : (
                            <p className="text-xs text-muted-foreground">{tx('view:selectDay')}</p>
                        )}
                    </div>
                </section>
            )}

            {ready && active.length > 0 && (
                <section className={cardClass}>
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                        <h3 className="mr-auto font-semibold">{tx('view:habits')}</h3>
                        <span className="text-xs text-muted-foreground">{tx('view:buildingFrame')}</span>
                        <AreaColorPicker
                            value={frameColor}
                            onChange={(color) => habitsActions.setBuildingFrameColor(color ?? DEFAULT_BUILDING_FRAME_COLOR)}
                            title={tx('view:buildingFrame')}
                            align="right"
                            noneLabel={tx('editor:colorDefault')}
                            customLabel={tx('editor:customColor')}
                            applyLabel={tx('editor:colorApply')}
                            cancelLabel={tx('editor:cancel')}
                        />
                    </div>
                    <SortableList
                        items={active}
                        getId={(habit) => habit.id}
                        onReorder={(next) => habitsActions.reorder(next.map((habit) => habit.id))}
                    >
                        <ul>
                            {active.map((habit) => (
                                <HabitListItem
                                    key={habit.id}
                                    habit={habit}
                                    today={today}
                                    frameColor={frameColor}
                                    onEdit={(target) => setEditing({ habit: target })}
                                    onConfirm={setPendingConfirm}
                                />
                            ))}
                        </ul>
                    </SortableList>
                </section>
            )}

            {ready && archived.length > 0 && (
                <section className={cardClass}>
                    <button type="button" className="flex w-full items-center gap-2 text-left font-semibold" aria-expanded={showArchived} onClick={() => setShowArchived((value) => !value)}>
                        {showArchived ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        {tx('view:archived', { count: archived.length })}
                    </button>
                    {showArchived && (
                        <ul className="mt-2 divide-y divide-border/40">
                            {archived.map((habit) => (
                                <li key={habit.id} className="flex items-center gap-2 py-1.5 text-sm">
                                    <HabitColorDot color={habit.color} />
                                    <span className="min-w-0 flex-1 truncate text-muted-foreground">{habit.name}</span>
                                    <button type="button" className={cn(smallButtonClass, 'py-0.5 text-xs')} onClick={() => habitsActions.restore(habit.id)}>
                                        <RotateCcw className="h-3.5 w-3.5" />
                                        {tx('habit:restore')}
                                    </button>
                                    <button type="button" className={iconButtonClass} aria-label={tx('habit:delete')} title={tx('habit:delete')} onClick={() => setPendingConfirm({ kind: 'delete', habit })}>
                                        <Trash2 className="h-4 w-4" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}

            {editing && (
                <HabitEditorDialog habit={editing.habit} today={today} onClose={() => setEditing(null)} />
            )}
            <ConfirmModal
                isOpen={Boolean(pendingConfirm)}
                title={confirmTexts?.title ?? ''}
                description={confirmTexts?.description}
                confirmLabel={confirmTexts?.label ?? ''}
                cancelLabel={tx('confirm:cancel')}
                destructive={confirmTexts?.destructive}
                onConfirm={handleConfirm}
                onCancel={() => setPendingConfirm(null)}
            />
        </div>
    );
}
