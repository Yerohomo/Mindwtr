import { useMemo, useState } from 'react';
import {
    AlertCircle,
    Archive,
    ArrowDown,
    ArrowUp,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    History,
    Pause,
    Pencil,
    Plus,
    RotateCcw,
    Trash2,
    X,
} from 'lucide-react';
import { ConfirmModal } from '../../components/ConfirmModal';
import { Dialog } from '../../components/ui/Dialog';
import { cn } from '../../lib/utils';
import { addDaysIso, isoWeekday, monthDates, shiftMonth } from './habits-dates';
import {
    BACKLOG_DAYS,
    findSlot,
    getBacklogSlots,
    getEffectiveVersion,
    getMonthRows,
    getSlotTitle,
    isHabitActive,
    isPauseActiveOn,
    sortHabits,
    type MonthCellKind,
} from './habits-logic';
import { type Habit, type HabitVersion } from './habits-model';
import { habitsActions, useEnsureHabitsLoaded, useHabitsStore, useHabitsToday } from './habits-store';
import { useHabitsText, type HabitsTranslator } from './habits-i18n';
import { HabitEditorDialog } from './HabitEditorDialog';
import { HabitColorDot, HabitSlotDetails, HabitStatusButtons } from './HabitSlotControls';

const cardClass = 'rounded-xl border border-border bg-card p-4';
const smallButtonClass = 'inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/50 px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground';
const iconButtonClass = 'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent';
const inputClass = 'w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40';

const CELL_CLASSES: Record<MonthCellKind, string> = {
    done: 'bg-success',
    missed: 'bg-destructive',
    no_chance: 'bg-muted-foreground/50',
    unmarked: 'border border-dashed border-muted-foreground/60',
    paused: 'bg-muted-foreground/15',
    future: 'border border-border',
    none: 'bg-muted/40',
};

const LEGEND: MonthCellKind[] = ['done', 'missed', 'no_chance', 'unmarked', 'paused', 'none'];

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
            return `${days}${items || tx('details.noItems')}`;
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
    const rows = useMemo(() => getMonthRows(data, year, month, today), [data, year, month, today]);
    const dates = monthDates(year, month);

    if (rows.length === 0) {
        return <p className="py-6 text-center text-sm text-muted-foreground">{tx('view.monthEmpty')}</p>;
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
                        <div className="flex min-w-0 items-center gap-1.5 pr-2 text-sm" title={row.title}>
                            <HabitColorDot color={row.habit.color} />
                            <span className={cn('truncate', !isHabitActive(row.habit, today) && 'text-muted-foreground')}>{row.title}</span>
                        </div>
                        {row.cells.map((cell) => {
                            const selected = selection?.habitId === row.habit.id
                                && selection.sessionId === row.sessionId
                                && selection.date === cell.date;
                            const label = `${formatDate(cell.date)} · ${tx(`status.${cell.kind}`)}`;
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
                        {tx(`status.${kind}`)}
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
                <button type="button" onClick={onClose} aria-label={tx('view.dismiss')} className={iconButtonClass}>
                    <X className="h-4 w-4" />
                </button>
            </div>
            {!slot && <p className="text-sm text-muted-foreground">{tx('details.notPlanned')}</p>}
            {slot && isFuture && (
                <>
                    <p className="text-xs text-muted-foreground">{tx('details.futureDay')}</p>
                    <p className="text-xs text-muted-foreground">{tx('details.version', { date: formatDate(slot.version.validFrom) })}</p>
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
    const backlog = useMemo(() => getBacklogSlots(data, today), [data, today]);
    if (backlog.length === 0) return null;
    return (
        <section className={cn(cardClass, 'border-warning/40 bg-warning/5')}>
            <div className="mb-2 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-warning" aria-hidden="true" />
                <h3 className="font-semibold">{tx('backlog.title', { count: backlog.length })}</h3>
                <span className="text-xs text-muted-foreground">{tx('backlog.hint', { days: BACKLOG_DAYS })}</span>
            </div>
            <ul className="divide-y divide-border/40">
                {backlog.map((slot) => (
                    <li key={slot.key} className="flex items-center gap-2 py-1.5 text-sm">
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

function HabitListItem({
    habit,
    today,
    isFirst,
    isLast,
    onEdit,
    onConfirm,
}: {
    habit: Habit;
    today: string;
    isFirst: boolean;
    isLast: boolean;
    onEdit: (habit: Habit) => void;
    onConfirm: (pending: PendingConfirm) => void;
}) {
    const { tx, formatDate, weekdayShort } = useHabitsText();
    const [showHistory, setShowHistory] = useState(false);
    const current = getEffectiveVersion(habit, today) ?? habit.versions[habit.versions.length - 1];
    const versions = [...habit.versions].reverse();
    return (
        <li className="py-2">
            <div className="flex items-center gap-2">
                <HabitColorDot color={habit.color} />
                <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{habit.name}</p>
                    {current && (
                        <p className="text-xs text-muted-foreground">
                            {tx('habit.since', { date: formatDate(current.validFrom) })}
                            {current.sessions.length > 1 && ` · ${tx('habit.sessions', { count: current.sessions.length })}`}
                        </p>
                    )}
                </div>
                <button type="button" className={iconButtonClass} disabled={isFirst} aria-label={tx('habit.moveUp')} title={tx('habit.moveUp')} onClick={() => habitsActions.move(habit.id, -1, today)}>
                    <ArrowUp className="h-4 w-4" />
                </button>
                <button type="button" className={iconButtonClass} disabled={isLast} aria-label={tx('habit.moveDown')} title={tx('habit.moveDown')} onClick={() => habitsActions.move(habit.id, 1, today)}>
                    <ArrowDown className="h-4 w-4" />
                </button>
                <button type="button" className={iconButtonClass} aria-expanded={showHistory} aria-label={tx('habit.history')} title={tx('habit.history')} onClick={() => setShowHistory((value) => !value)}>
                    <History className="h-4 w-4" />
                </button>
                <button type="button" className={iconButtonClass} aria-label={tx('habit.edit')} title={tx('habit.edit')} onClick={() => onEdit(habit)}>
                    <Pencil className="h-4 w-4" />
                </button>
                <button type="button" className={iconButtonClass} aria-label={tx('habit.archive')} title={tx('habit.archive')} onClick={() => onConfirm({ kind: 'archive', habit })}>
                    <Archive className="h-4 w-4" />
                </button>
            </div>
            {showHistory && (
                <ol className="ml-5 mt-2 space-y-2 border-l border-border pl-3">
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
                                        aria-label={tx('habit.deleteVersion')}
                                        title={tx('habit.deleteVersion')}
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
        </li>
    );
}

function PauseDialog({ habits, today, onClose }: { habits: Habit[]; today: string; onClose: () => void }) {
    const { tx } = useHabitsText();
    const [habitId, setHabitId] = useState('');
    const [from, setFrom] = useState(today);
    const [to, setTo] = useState('');
    const [note, setNote] = useState('');
    const titleId = 'habit-pause-title';
    const invalid = !from || (to !== '' && to < from);

    const handleSave = () => {
        if (invalid) return;
        if (habitsActions.addPause({ habitId: habitId || undefined, from, to: to || undefined, note })) onClose();
    };

    return (
        <Dialog onClose={onClose} labelledBy={titleId}>
            <div className="space-y-3 px-4 py-4">
                <h2 id={titleId} className="text-lg font-semibold">{tx('pause.title')}</h2>
                <p className="text-xs text-muted-foreground">{tx('pause.hint')}</p>
                <label className="block space-y-1">
                    <span className="text-sm">{tx('pause.habit')}</span>
                    <select className={inputClass} value={habitId} onChange={(event) => setHabitId(event.target.value)}>
                        <option value="">{tx('pause.allHabits')}</option>
                        {habits.map((habit) => <option key={habit.id} value={habit.id}>{habit.name}</option>)}
                    </select>
                </label>
                <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                        <span className="text-sm">{tx('pause.from')}</span>
                        <input type="date" className={inputClass} value={from} onChange={(event) => setFrom(event.target.value)} />
                    </label>
                    <label className="block space-y-1">
                        <span className="text-sm">{tx('pause.to')}</span>
                        <input type="date" className={inputClass} value={to} min={from} onChange={(event) => setTo(event.target.value)} />
                    </label>
                </div>
                <label className="block space-y-1">
                    <span className="text-sm">{tx('pause.note')}</span>
                    <input className={inputClass} value={note} placeholder={tx('pause.notePlaceholder')} onChange={(event) => setNote(event.target.value)} />
                </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-border px-4 py-3">
                <button type="button" onClick={onClose} className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted">
                    {tx('pause.cancel')}
                </button>
                <button
                    type="button"
                    onClick={handleSave}
                    disabled={invalid}
                    className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                    {tx('pause.save')}
                </button>
            </div>
        </Dialog>
    );
}

function PausesCard({ today, onAdd }: { today: string; onAdd: () => void }) {
    const { tx, formatDate } = useHabitsText();
    const data = useHabitsStore((state) => state.data);
    const pauses = [...data.pauses].sort((a, b) => b.from.localeCompare(a.from));
    const habitName = (habitId?: string) => (
        habitId ? data.habits.find((habit) => habit.id === habitId)?.name ?? '—' : tx('pause.allHabits')
    );
    return (
        <section className={cardClass}>
            <div className="mb-2 flex items-center gap-2">
                <Pause className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <h3 className="font-semibold">{tx('view.pauses')}</h3>
                <button type="button" className={cn(smallButtonClass, 'ml-auto py-1 text-xs')} onClick={onAdd}>
                    <Plus className="h-3.5 w-3.5" />
                    {tx('view.addPause')}
                </button>
            </div>
            {pauses.length === 0 ? (
                <p className="text-sm text-muted-foreground">{tx('view.noPauses')}</p>
            ) : (
                <ul className="divide-y divide-border/40">
                    {pauses.map((pause) => {
                        const ongoing = isPauseActiveOn(pause, today) && (pause.to === undefined || pause.to > today);
                        return (
                            <li key={pause.id} className="flex flex-wrap items-center gap-2 py-1.5 text-sm">
                                <span className={cn('font-medium', ongoing && 'text-primary')}>{habitName(pause.habitId)}</span>
                                <span className="text-muted-foreground">
                                    {formatDate(pause.from)} – {pause.to ? formatDate(pause.to) : tx('pause.openEnded')}
                                </span>
                                {pause.note && <span className="text-muted-foreground">· {pause.note}</span>}
                                <span className="ml-auto flex gap-1">
                                    {ongoing && (
                                        <button type="button" className={cn(smallButtonClass, 'py-0.5 text-xs')} onClick={() => habitsActions.endPause(pause.id, addDaysIso(today, -1))}>
                                            {tx('pause.end')}
                                        </button>
                                    )}
                                    <button type="button" className={iconButtonClass} aria-label={tx('pause.remove')} title={tx('pause.remove')} onClick={() => habitsActions.removePause(pause.id)}>
                                        <Trash2 className="h-4 w-4" />
                                    </button>
                                </span>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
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
    const location = useHabitsStore((state) => state.location);
    const retryLoad = useHabitsStore((state) => state.retryLoad);
    const dismissLoadWarning = useHabitsStore((state) => state.dismissLoadWarning);

    const [month, setMonth] = useState(() => ({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) }));
    const [selection, setSelection] = useState<Selection | null>(null);
    const [editing, setEditing] = useState<{ habit?: Habit } | null>(null);
    const [pauseOpen, setPauseOpen] = useState(false);
    const [showArchived, setShowArchived] = useState(false);
    const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

    const sorted = sortHabits(data.habits);
    const active = sorted.filter((habit) => isHabitActive(habit, today));
    const archived = sorted.filter((habit) => !isHabitActive(habit, today));
    const ready = loadState === 'ready';

    const confirmTexts = pendingConfirm && {
        archive: { title: tx('habit.archiveConfirmTitle'), description: tx('habit.archiveConfirmText'), label: tx('habit.archive'), destructive: false },
        delete: { title: tx('habit.deleteConfirmTitle'), description: tx('habit.deleteConfirmText'), label: tx('habit.delete'), destructive: true },
        deleteVersion: { title: tx('habit.deleteVersionConfirmTitle'), description: tx('habit.deleteVersionConfirmText'), label: tx('habit.deleteVersion'), destructive: true },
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
                <h2 className="mr-auto text-2xl font-bold">{tx('view.title')}</h2>
                <button type="button" className={smallButtonClass} onClick={() => setPauseOpen(true)} disabled={!ready || active.length === 0}>
                    <Pause className="h-4 w-4" />
                    {tx('view.addPause')}
                </button>
                <button
                    type="button"
                    onClick={() => setEditing({})}
                    disabled={!ready}
                    className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                    <Plus className="h-4 w-4" />
                    {tx('view.newHabit')}
                </button>
            </header>

            {loadState === 'error' && (
                <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    <span className="flex-1">{tx('view.loadError')} {loadError}</span>
                    <button type="button" className="underline" onClick={() => { void retryLoad(); }}>{tx('view.retry')}</button>
                </div>
            )}
            {saveError && (
                <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {tx('view.saveError', { message: saveError })}
                </div>
            )}
            {loadWarning && (
                <div role="status" className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
                    <span className="flex-1">{tx(`view.warning.${loadWarning}`)}</span>
                    <button type="button" className="underline" onClick={dismissLoadWarning}>{tx('view.dismiss')}</button>
                </div>
            )}

            {ready && data.habits.length === 0 && (
                <div className={cn(cardClass, 'text-center text-sm text-muted-foreground')}>{tx('view.empty')}</div>
            )}

            {ready && <BacklogCard today={today} />}

            {ready && data.habits.length > 0 && (
                <section className={cardClass}>
                    <div className="mb-3 flex items-center gap-2">
                        <button type="button" className={iconButtonClass} aria-label={tx('view.prevMonth')} title={tx('view.prevMonth')} onClick={() => goToMonth(-1)}>
                            <ChevronLeft className="h-4 w-4" />
                        </button>
                        <h3 className="min-w-[10rem] text-center font-semibold capitalize">{formatMonth(month.year, month.month)}</h3>
                        <button type="button" className={iconButtonClass} aria-label={tx('view.nextMonth')} title={tx('view.nextMonth')} onClick={() => goToMonth(1)}>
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
                            {tx('view.today')}
                        </button>
                    </div>
                    <MonthGrid year={month.year} month={month.month} today={today} selection={selection} onSelect={setSelection} />
                    <div className="mt-3">
                        {selection ? (
                            <SelectionDetails selection={selection} today={today} onClose={() => setSelection(null)} />
                        ) : (
                            <p className="text-xs text-muted-foreground">{tx('view.selectDay')}</p>
                        )}
                    </div>
                </section>
            )}

            {ready && active.length > 0 && (
                <section className={cardClass}>
                    <h3 className="mb-1 font-semibold">{tx('view.habits')}</h3>
                    <ul className="divide-y divide-border/40">
                        {active.map((habit, index) => (
                            <HabitListItem
                                key={habit.id}
                                habit={habit}
                                today={today}
                                isFirst={index === 0}
                                isLast={index === active.length - 1}
                                onEdit={(target) => setEditing({ habit: target })}
                                onConfirm={setPendingConfirm}
                            />
                        ))}
                    </ul>
                </section>
            )}

            {ready && archived.length > 0 && (
                <section className={cardClass}>
                    <button type="button" className="flex w-full items-center gap-2 text-left font-semibold" aria-expanded={showArchived} onClick={() => setShowArchived((value) => !value)}>
                        {showArchived ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        {tx('view.archived', { count: archived.length })}
                    </button>
                    {showArchived && (
                        <ul className="mt-2 divide-y divide-border/40">
                            {archived.map((habit) => (
                                <li key={habit.id} className="flex items-center gap-2 py-1.5 text-sm">
                                    <HabitColorDot color={habit.color} />
                                    <span className="min-w-0 flex-1 truncate text-muted-foreground">{habit.name}</span>
                                    <button type="button" className={cn(smallButtonClass, 'py-0.5 text-xs')} onClick={() => habitsActions.restore(habit.id)}>
                                        <RotateCcw className="h-3.5 w-3.5" />
                                        {tx('habit.restore')}
                                    </button>
                                    <button type="button" className={iconButtonClass} aria-label={tx('habit.delete')} title={tx('habit.delete')} onClick={() => setPendingConfirm({ kind: 'delete', habit })}>
                                        <Trash2 className="h-4 w-4" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}

            {ready && data.habits.length > 0 && <PausesCard today={today} onAdd={() => setPauseOpen(true)} />}

            {location && location !== 'memory' && location !== 'localStorage' && (
                <p className="break-all text-xs text-muted-foreground">{tx('view.fileLocation', { path: location })}</p>
            )}

            {editing && (
                <HabitEditorDialog habit={editing.habit} today={today} onClose={() => setEditing(null)} />
            )}
            {pauseOpen && <PauseDialog habits={active} today={today} onClose={() => setPauseOpen(false)} />}
            <ConfirmModal
                isOpen={Boolean(pendingConfirm)}
                title={confirmTexts?.title ?? ''}
                description={confirmTexts?.description}
                confirmLabel={confirmTexts?.label ?? ''}
                cancelLabel={tx('confirm.cancel')}
                destructive={confirmTexts?.destructive}
                onConfirm={handleConfirm}
                onCancel={() => setPendingConfirm(null)}
            />
        </div>
    );
}
