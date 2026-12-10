import { useEffect, useState, type CSSProperties } from 'react';
import { Check, Minus, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { countCheckedItems, type HabitSlot } from './habits-logic';
import { getBuildingFrameColor, resolveHabitColor, type HabitStatus } from './habits-model';
import { habitsActions, useHabitsStore } from './habits-store';
import { useHabitsText } from './habits-i18n';

export function HabitColorDot({ color, className }: { color: string; className?: string }) {
    return (
        <span
            aria-hidden="true"
            className={cn('inline-block h-2.5 w-2.5 shrink-0 rounded-full', className)}
            style={{ backgroundColor: resolveHabitColor(color) }}
        />
    );
}

export function useBuildingFrameColor(): string {
    return useHabitsStore((state) => getBuildingFrameColor(state.data));
}

// Habits being built get a colored frame; others keep a transparent one so rows stay aligned.
export const buildingFrameClass = 'rounded-md border-2 border-transparent';

export const buildingFrameStyle = (building: boolean | undefined, color: string): CSSProperties | undefined => (
    building ? { borderColor: color } : undefined
);

const STATUS_BUTTONS: { status: HabitStatus; Icon: typeof Check; activeClass: string }[] = [
    { status: 'done', Icon: Check, activeClass: 'border-success bg-success text-success-foreground' },
    { status: 'missed', Icon: X, activeClass: 'border-destructive bg-destructive text-destructive-foreground' },
    { status: 'no_chance', Icon: Minus, activeClass: 'border-muted-foreground bg-muted-foreground text-background' },
];

export function HabitStatusButtons({
    slot,
    size = 'sm',
    disabled = false,
}: {
    slot: HabitSlot;
    size?: 'sm' | 'md';
    disabled?: boolean;
}) {
    const { tx } = useHabitsText();
    const current = slot.entry?.status;
    return (
        <div className="flex shrink-0 items-center gap-1" role="group">
            {STATUS_BUTTONS.map(({ status, Icon, activeClass }) => {
                const active = current === status;
                const label = tx(`status.${status}`);
                return (
                    <button
                        key={status}
                        type="button"
                        disabled={disabled}
                        aria-pressed={active}
                        aria-label={label}
                        title={active ? `${label} · ${tx('status.clear')}` : label}
                        onClick={() => habitsActions.setStatus(slot, active ? null : status)}
                        className={cn(
                            'inline-flex items-center justify-center rounded border transition-colors disabled:opacity-50',
                            size === 'sm' ? 'h-6 w-6' : 'h-8 w-8',
                            active
                                ? activeClass
                                : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
                        )}
                    >
                        <Icon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" />
                    </button>
                );
            })}
        </div>
    );
}

export function HabitItemsProgress({ slot }: { slot: HabitSlot }) {
    const { checked, total } = countCheckedItems(slot);
    if (total === 0) return null;
    return <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{checked}/{total}</span>;
}

// Checklist of the variant valid that day plus the entry note.
export function HabitSlotDetails({ slot, showVersion = false }: { slot: HabitSlot; showVersion?: boolean }) {
    const { tx, formatDate } = useHabitsText();
    const savedNote = slot.entry?.note ?? '';
    const [note, setNote] = useState(savedNote);

    useEffect(() => {
        setNote(savedNote);
    }, [savedNote, slot.key]);

    const commitNote = () => {
        if (note.trim() !== savedNote) habitsActions.setNote(slot, note);
    };

    return (
        <div className="space-y-2 text-sm">
            {showVersion && (
                <p className="text-xs text-muted-foreground">{tx('details.version', { date: formatDate(slot.version.validFrom) })}</p>
            )}
            {slot.variant.items.length > 0 && (
                <ul className="space-y-1" aria-label={tx('details.items')}>
                    {slot.variant.items.map((item) => {
                        const checked = Boolean(slot.entry?.items?.[item.id]);
                        return (
                            <li key={item.id}>
                                <label className="flex cursor-pointer items-start gap-2">
                                    <input
                                        type="checkbox"
                                        className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                                        checked={checked}
                                        onChange={() => habitsActions.toggleItem(slot, item.id)}
                                    />
                                    <span className={cn(checked && 'text-muted-foreground line-through')}>{item.title}</span>
                                </label>
                            </li>
                        );
                    })}
                </ul>
            )}
            <label className="block">
                <span className="sr-only">{tx('details.note')}</span>
                <textarea
                    value={note}
                    rows={2}
                    placeholder={tx('details.notePlaceholder')}
                    onChange={(event) => setNote(event.target.value)}
                    onBlur={commitNote}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                            event.preventDefault();
                            commitNote();
                        }
                    }}
                    className="w-full resize-y rounded-md border border-border bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
            </label>
        </div>
    );
}
