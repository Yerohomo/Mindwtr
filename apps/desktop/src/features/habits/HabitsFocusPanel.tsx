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
import { useHabitsStore } from './habits-store';
import { useHabitsText } from './habits-i18n';
import { HabitColorDot, HabitItemsProgress, HabitSlotDetails, HabitStatusButtons } from './HabitSlotControls';

function HabitSlotRow({ slot, showDate = false }: { slot: HabitSlot; showDate?: boolean }) {
    const { tx, formatShortDay } = useHabitsText();
    const [expanded, setExpanded] = useState(false);
    const status = slot.entry?.status;
    const title = getSlotTitle(slot.habit, slot.session, slot.version);
    const paused = Boolean(slot.pause) && !status;
    return (
        <li className="py-1">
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
                                (status === 'done' || status === 'no_chance' || paused) && 'text-muted-foreground',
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
                {paused ? (
                    <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{tx('status.paused')}</span>
                ) : (
                    <HabitStatusButtons slot={slot} />
                )}
            </div>
            {expanded && (
                <div className="ml-5 mt-1.5">
                    <HabitSlotDetails slot={slot} />
                </div>
            )}
        </li>
    );
}

function BacklogSection({ slots }: { slots: HabitSlot[] }) {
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
                <ul className="mt-1.5 divide-y divide-border/40">
                    {slots.map((slot) => <HabitSlotRow key={slot.key} slot={slot} showDate />)}
                </ul>
            )}
        </div>
    );
}

export function HabitsFocusPanel({
    today,
    onOpenHabits,
    collapsible = false,
}: {
    today: string;
    onOpenHabits: () => void;
    collapsible?: boolean;
}) {
    const { tx } = useHabitsText();
    const data = useHabitsStore((state) => state.data);
    const [collapsed, setCollapsed] = useState(collapsible);
    const todaySlots = useMemo(() => getSlotsForDate(data, today), [data, today]);
    const backlog = useMemo(() => getBacklogSlots(data, today), [data, today]);
    const progress = countProgress(todaySlots);
    const groups = TIME_BUCKETS
        .map((bucket) => ({ bucket, slots: todaySlots.filter((slot) => getTimeBucket(slot.session.time) === bucket) }))
        .filter((group) => group.slots.length > 0);
    const showBody = !collapsible || !collapsed;

    return (
        <section className="space-y-2 rounded-xl border border-border bg-card p-3" aria-label={tx('panel.title')} data-habits-panel>
            <header className="flex items-center gap-2">
                {collapsible && (
                    <button
                        type="button"
                        onClick={() => setCollapsed((value) => !value)}
                        aria-expanded={!collapsed}
                        aria-label={collapsed ? tx('panel.expand') : tx('panel.collapse')}
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted"
                    >
                        {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                )}
                <Repeat className="h-4 w-4 text-primary" aria-hidden="true" />
                <h3 className="text-base font-semibold">{tx('panel.title')}</h3>
                <span className="text-sm tabular-nums text-muted-foreground" title={tx('panel.todayHint')}>
                    {tx('panel.today', progress)}
                </span>
                {collapsible && collapsed && backlog.length > 0 && (
                    <AlertCircle className="h-4 w-4 text-warning" aria-label={tx('backlog.title', { count: backlog.length })} />
                )}
                <button
                    type="button"
                    onClick={onOpenHabits}
                    aria-label={tx('panel.openView')}
                    title={tx('panel.openView')}
                    className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded border border-border bg-muted/50 text-muted-foreground transition-colors hover:bg-muted"
                >
                    <CalendarDays className="h-4 w-4" />
                </button>
            </header>
            {showBody && (
                <>
                    <BacklogSection slots={backlog} />
                    {groups.length === 0 ? (
                        <p className="text-sm text-muted-foreground">{tx('panel.nothingToday')}</p>
                    ) : (
                        groups.map((group) => (
                            <div key={group.bucket}>
                                <p className="mt-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                    {tx(`bucket.${group.bucket}`)}
                                </p>
                                <ul className="divide-y divide-border/40">
                                    {group.slots.map((slot) => <HabitSlotRow key={slot.key} slot={slot} />)}
                                </ul>
                            </div>
                        ))
                    )}
                </>
            )}
        </section>
    );
}
