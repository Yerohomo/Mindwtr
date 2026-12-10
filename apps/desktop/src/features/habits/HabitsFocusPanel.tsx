import { useMemo, useState } from 'react';
import { AlertCircle, CalendarDays, ChevronDown, ChevronRight, Repeat } from 'lucide-react';
import { cn } from '../../lib/utils';
import {
    BACKLOG_DAYS,
    countProgress,
    getBacklogSlots,
    getSlotsForDate,
    getSlotTitle,
    getTimeBucket,
    TIME_BUCKETS,
    type HabitSlot,
} from './habits-logic';
import { useHabitsPanelCollapsed } from './habits-panel-store';
import { useHabitsStore } from './habits-store';
import { useHabitsText } from './habits-i18n';
import {
    buildingFrameClass,
    buildingFrameStyle,
    HabitColorDot,
    HabitItemsProgress,
    HabitSlotDetails,
    HabitStatusButtons,
    useBuildingFrameColor,
} from './HabitSlotControls';

function HabitSlotRow({ slot, frameColor, showDate = false }: { slot: HabitSlot; frameColor: string; showDate?: boolean }) {
    const { tx, formatShortDay } = useHabitsText();
    const [expanded, setExpanded] = useState(false);
    const status = slot.entry?.status;
    const title = getSlotTitle(slot.habit, slot.session, slot.version);
    return (
        <li
            className={cn('my-0.5 px-1 py-1', buildingFrameClass)}
            style={buildingFrameStyle(slot.habit.building, frameColor)}
            data-habit-building={slot.habit.building ? '' : undefined}
        >
            <div className="flex items-center gap-2">
                <button
                    type="button"
                    onClick={() => setExpanded((value) => !value)}
                    aria-expanded={expanded}
                    title={tx('details.toggle')}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-0.5 text-left text-sm hover:bg-muted/60"
                >
                    <HabitColorDot color={slot.habit.color} />
                    <span className="min-w-0 flex-1">
                        {showDate && (
                            <span className="mr-1.5 text-xs text-muted-foreground">{formatShortDay(slot.date)}</span>
                        )}
                        <span
                            className={cn(
                                'break-words',
                                (status === 'done' || status === 'no_chance') && 'text-muted-foreground',
                                status === 'done' && 'line-through',
                            )}
                        >
                            {title}
                        </span>
                        {slot.session.time && !showDate && (
                            <span className="ml-1.5 text-xs text-muted-foreground">{slot.session.time}</span>
                        )}
                    </span>
                    <HabitItemsProgress slot={slot} />
                </button>
                <HabitStatusButtons slot={slot} />
            </div>
            {expanded && (
                <div className="ml-5 mt-1.5">
                    <HabitSlotDetails slot={slot} />
                </div>
            )}
        </li>
    );
}

function BacklogSection({ slots, frameColor }: { slots: HabitSlot[]; frameColor: string }) {
    const { tx } = useHabitsText();
    const [open, setOpen] = useState(false);
    if (slots.length === 0) return null;
    return (
        <div className="rounded-lg border border-warning/40 bg-warning/10 px-2.5 py-2">
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-expanded={open}
                className="flex w-full items-center gap-2 text-left text-sm"
                title={tx('backlog.hint', { days: BACKLOG_DAYS })}
            >
                <AlertCircle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                <span className="flex-1 font-medium">{tx('backlog.title', { count: slots.length })}</span>
                <span className="text-xs text-muted-foreground">{open ? tx('backlog.hide') : tx('backlog.show')}</span>
            </button>
            {open && (
                <ul className="mt-1.5">
                    {slots.map((slot) => <HabitSlotRow key={slot.key} slot={slot} frameColor={frameColor} showDate />)}
                </ul>
            )}
        </div>
    );
}

export function HabitsFocusPanel({ today, onOpenHabits }: { today: string; onOpenHabits: () => void }) {
    const { tx } = useHabitsText();
    const data = useHabitsStore((state) => state.data);
    const frameColor = useBuildingFrameColor();
    const [collapsed, toggleCollapsed] = useHabitsPanelCollapsed();
    const todaySlots = useMemo(() => getSlotsForDate(data, today), [data, today]);
    const backlog = useMemo(() => getBacklogSlots(data, today), [data, today]);
    const progress = countProgress(todaySlots);
    const groups = TIME_BUCKETS
        .map((bucket) => ({ bucket, slots: todaySlots.filter((slot) => getTimeBucket(slot.session.time) === bucket) }))
        .filter((group) => group.slots.length > 0);
    const bodyId = 'habits-focus-panel-body';

    return (
        <section className="space-y-2 rounded-xl border border-border bg-card p-3" aria-label={tx('panel.title')} data-habits-panel>
            <header className="flex items-center gap-2">
                <h3 className="min-w-0 flex-1">
                    <button
                        type="button"
                        onClick={toggleCollapsed}
                        aria-expanded={!collapsed}
                        aria-controls={bodyId}
                        title={collapsed ? tx('panel.expand') : tx('panel.collapse')}
                        className="flex w-full items-center gap-2 rounded-md text-left font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30"
                    >
                        {collapsed
                            ? <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                            : <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />}
                        <Repeat className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        <span>{tx('panel.title')}</span>
                        <span className="text-sm font-normal tabular-nums text-muted-foreground" title={tx('panel.todayHint')}>
                            {tx('panel.today', progress)}
                        </span>
                        {collapsed && backlog.length > 0 && (
                            <AlertCircle className="h-4 w-4 shrink-0 text-warning" aria-label={tx('backlog.title', { count: backlog.length })} />
                        )}
                    </button>
                </h3>
                <button
                    type="button"
                    onClick={onOpenHabits}
                    aria-label={tx('panel.openView')}
                    title={tx('panel.openView')}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-border bg-muted/50 text-muted-foreground transition-colors hover:bg-muted"
                >
                    <CalendarDays className="h-4 w-4" />
                </button>
            </header>
            {!collapsed && (
                <div id={bodyId} className="space-y-2">
                    <BacklogSection slots={backlog} frameColor={frameColor} />
                    {groups.length === 0 ? (
                        <p className="text-sm text-muted-foreground">{tx('panel.nothingToday')}</p>
                    ) : (
                        groups.map((group) => (
                            <div key={group.bucket}>
                                <p className="mt-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                    {tx(`bucket.${group.bucket}`)}
                                </p>
                                <ul>
                                    {group.slots.map((slot) => <HabitSlotRow key={slot.key} slot={slot} frameColor={frameColor} />)}
                                </ul>
                            </div>
                        ))
                    )}
                </div>
            )}
        </section>
    );
}
