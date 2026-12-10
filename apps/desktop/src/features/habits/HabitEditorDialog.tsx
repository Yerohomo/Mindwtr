import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { Dialog } from '../../components/ui/Dialog';
import { Switch } from '../../components/ui/Switch';
import { AreaColorPicker } from '../../components/views/projects/AreaColorPicker';
import { cn } from '../../lib/utils';
import {
    createEmptySession,
    createNewHabitDraft,
    draftFromHabit,
    validateHabitDraft,
    type DraftError,
    type HabitDraft,
} from './habits-logic';
import {
    createHabitId,
    HABIT_COLOR_KEYS,
    HABIT_COLORS,
    isHexColor,
    type Habit,
    type HabitSession,
    type HabitVariant,
} from './habits-model';
import { habitsActions } from './habits-store';
import { useHabitsText } from './habits-i18n';
import { SortableItem, SortableList } from './HabitSortable';
import { HabitDescriptionField } from './HabitDescriptionField';

const inputClass = 'w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40';
const smallButtonClass = 'inline-flex items-center gap-1 rounded border border-border bg-muted/50 px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground';
const iconButtonClass = 'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground';

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

export function HabitEditorDialog({ habit, today, onClose }: { habit?: Habit; today: string; onClose: () => void }) {
    const { tx, weekdayShort } = useHabitsText();
    const [draft, setDraft] = useState<HabitDraft>(() => (habit ? draftFromHabit(habit, today) : createNewHabitDraft(today)));
    const [errors, setErrors] = useState<DraftError[]>([]);
    const titleId = 'habit-editor-title';
    const customColorSelected = isHexColor(draft.color);

    const updateSession = (sessionId: string, update: (session: HabitSession) => HabitSession) => {
        setDraft((current) => ({
            ...current,
            sessions: current.sessions.map((session) => (session.id === sessionId ? update(session) : session)),
        }));
    };

    const updateVariant = (sessionId: string, variantId: string, update: (variant: HabitVariant) => HabitVariant) => {
        updateSession(sessionId, (session) => ({
            ...session,
            variants: session.variants.map((variant) => (variant.id === variantId ? update(variant) : variant)),
        }));
    };

    const handleSave = () => {
        const nextErrors = validateHabitDraft(draft);
        setErrors(nextErrors);
        if (nextErrors.length > 0) return;
        if (habitsActions.saveDraft(habit?.id, draft)) onClose();
    };

    return (
        <Dialog onClose={onClose} labelledBy={titleId} panelClassName="max-w-2xl" closeOnBackdrop={false}>
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <h2 id={titleId} className="text-lg font-semibold">{habit ? tx('editor:editTitle') : tx('editor:newTitle')}</h2>
                <button type="button" onClick={onClose} aria-label={tx('editor:cancel')} className={iconButtonClass}>
                    <X className="h-4 w-4" />
                </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
                <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <label className="block space-y-1">
                        <span className="text-sm font-medium">{tx('editor:name')}</span>
                        <input
                            className={inputClass}
                            value={draft.name}
                            placeholder={tx('editor:namePlaceholder')}
                            autoFocus
                            onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
                        />
                    </label>
                    <div className="space-y-1">
                        <span className="text-sm font-medium">{tx('editor:color')}</span>
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {HABIT_COLOR_KEYS.map((color) => (
                                <button
                                    key={color}
                                    type="button"
                                    aria-label={color}
                                    aria-pressed={draft.color === color}
                                    onClick={() => setDraft((current) => ({ ...current, color }))}
                                    className={cn(
                                        'h-6 w-6 rounded-full border-2 transition-transform',
                                        draft.color === color ? 'scale-110 border-foreground' : 'border-transparent',
                                    )}
                                    style={{ backgroundColor: HABIT_COLORS[color] }}
                                />
                            ))}
                            <div className={cn('rounded-lg border-2', customColorSelected ? 'border-foreground' : 'border-transparent')}>
                                <AreaColorPicker
                                    value={customColorSelected ? draft.color : undefined}
                                    onChange={(color) => setDraft((current) => ({ ...current, color: color ?? 'blue' }))}
                                    title={tx('editor:customColor')}
                                    align="right"
                                    noneLabel={tx('editor:colorDefault')}
                                    customLabel={tx('editor:customColor')}
                                    applyLabel={tx('editor:colorApply')}
                                    cancelLabel={tx('editor:cancel')}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                <div className="space-y-1">
                    <span id="habit-editor-description" className="text-sm font-medium">{tx('editor:description')}</span>
                    <p className="text-xs text-muted-foreground">{tx('editor:descriptionHint')}</p>
                    <HabitDescriptionField
                        value={draft.description}
                        onChange={(description) => setDraft((current) => ({ ...current, description }))}
                        placeholder={tx('editor:descriptionPlaceholder')}
                        labelledBy="habit-editor-description"
                    />
                </div>

                <div className="flex items-start gap-3">
                    <Switch
                        checked={draft.building}
                        onCheckedChange={(building) => setDraft((current) => ({ ...current, building }))}
                        aria-labelledby="habit-editor-building"
                    />
                    <div>
                        <p id="habit-editor-building" className="text-sm font-medium">{tx('editor:building')}</p>
                        <p className="text-xs text-muted-foreground">{tx('editor:buildingHint')}</p>
                    </div>
                </div>

                <label className="block space-y-1">
                    <span className="text-sm font-medium">{tx('editor:validFrom')}</span>
                    <input
                        type="date"
                        className={cn(inputClass, 'w-auto')}
                        value={draft.validFrom}
                        onChange={(event) => setDraft((current) => ({ ...current, validFrom: event.target.value }))}
                    />
                    <span className="block text-xs text-muted-foreground">
                        {habit ? tx('editor:validFromEdit') : tx('editor:validFromNew')}
                    </span>
                </label>

                <div className="space-y-2">
                    <div>
                        <h3 className="text-sm font-medium">{tx('editor:sessions')}</h3>
                        <p className="text-xs text-muted-foreground">{tx('editor:sessionsHint')} {tx('editor:variantsHint')}</p>
                    </div>

                    <SortableList
                        items={draft.sessions}
                        getId={(session) => session.id}
                        onReorder={(sessions) => setDraft((current) => ({ ...current, sessions }))}
                    >
                        <div className="space-y-2">
                            {draft.sessions.map((session) => (
                                <SortableItem
                                    key={session.id}
                                    id={session.id}
                                    dragLabel={tx('drag:handle')}
                                    className="space-y-3 rounded-lg border border-border bg-muted/20 p-3"
                                >
                                    {(sessionHandle) => (
                                        <>
                                            <div className="flex flex-wrap items-end gap-2">
                                                <div className="pb-1">{sessionHandle}</div>
                                                <label className="min-w-[10rem] flex-1 space-y-1">
                                                    <span className="text-xs text-muted-foreground">{tx('editor:sessionLabel')}</span>
                                                    <input
                                                        className={inputClass}
                                                        value={session.label}
                                                        placeholder={tx('editor:sessionLabelPlaceholder')}
                                                        onChange={(event) => updateSession(session.id, (current) => ({ ...current, label: event.target.value }))}
                                                    />
                                                </label>
                                                <label className="space-y-1">
                                                    <span className="text-xs text-muted-foreground">{tx('editor:time')}</span>
                                                    <input
                                                        type="time"
                                                        className={cn(inputClass, 'w-auto')}
                                                        value={session.time ?? ''}
                                                        onChange={(event) => updateSession(session.id, (current) => {
                                                            const next: HabitSession = { ...current, time: event.target.value };
                                                            if (!event.target.value) delete next.time;
                                                            return next;
                                                        })}
                                                    />
                                                </label>
                                                {draft.sessions.length > 1 && (
                                                    <button
                                                        type="button"
                                                        className={iconButtonClass}
                                                        aria-label={tx('editor:removeSession')}
                                                        title={tx('editor:removeSession')}
                                                        onClick={() => setDraft((current) => ({
                                                            ...current,
                                                            sessions: current.sessions.filter((candidate) => candidate.id !== session.id),
                                                        }))}
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </button>
                                                )}
                                            </div>

                                            {session.variants.map((variant) => (
                                                <div key={variant.id} className="space-y-2 rounded-md border border-border/70 bg-background p-2.5">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className="mr-1 text-xs text-muted-foreground">{tx('editor:variant')}</span>
                                                        {ALL_DAYS.map((day) => {
                                                            const selected = variant.days.includes(day);
                                                            const usedElsewhere = session.variants.some((other) => other.id !== variant.id && other.days.includes(day));
                                                            return (
                                                                <button
                                                                    key={day}
                                                                    type="button"
                                                                    aria-pressed={selected}
                                                                    onClick={() => updateVariant(session.id, variant.id, (current) => ({
                                                                        ...current,
                                                                        days: selected
                                                                            ? current.days.filter((candidate) => candidate !== day)
                                                                            : [...current.days, day].sort((a, b) => a - b),
                                                                    }))}
                                                                    className={cn(
                                                                        'min-w-[2.25rem] rounded-full border px-2 py-0.5 text-xs transition-colors',
                                                                        selected
                                                                            ? 'border-primary bg-primary text-primary-foreground'
                                                                            : 'border-border bg-muted/50 text-muted-foreground hover:bg-muted',
                                                                        !selected && usedElsewhere && 'opacity-40',
                                                                    )}
                                                                >
                                                                    {weekdayShort[day - 1]}
                                                                </button>
                                                            );
                                                        })}
                                                        {session.variants.length > 1 && (
                                                            <button
                                                                type="button"
                                                                className={cn(iconButtonClass, 'ml-auto')}
                                                                aria-label={tx('editor:removeVariant')}
                                                                title={tx('editor:removeVariant')}
                                                                onClick={() => updateSession(session.id, (current) => ({
                                                                    ...current,
                                                                    variants: current.variants.filter((candidate) => candidate.id !== variant.id),
                                                                }))}
                                                            >
                                                                <Trash2 className="h-4 w-4" />
                                                            </button>
                                                        )}
                                                    </div>

                                                    <div className="space-y-1.5">
                                                        <span className="text-xs text-muted-foreground">{tx('editor:items')}</span>
                                                        <SortableList
                                                            items={variant.items}
                                                            getId={(item) => item.id}
                                                            onReorder={(items) => updateVariant(session.id, variant.id, (current) => ({ ...current, items }))}
                                                        >
                                                            <div className="space-y-1.5">
                                                                {variant.items.map((item) => (
                                                                    <SortableItem
                                                                        key={item.id}
                                                                        id={item.id}
                                                                        dragLabel={tx('drag:handle')}
                                                                        className="flex items-center gap-1.5"
                                                                    >
                                                                        {(itemHandle) => (
                                                                            <>
                                                                                {itemHandle}
                                                                                <input
                                                                                    className={inputClass}
                                                                                    value={item.title}
                                                                                    placeholder={tx('editor:itemPlaceholder')}
                                                                                    onChange={(event) => updateVariant(session.id, variant.id, (current) => ({
                                                                                        ...current,
                                                                                        items: current.items.map((candidate) => (
                                                                                            candidate.id === item.id ? { ...candidate, title: event.target.value } : candidate
                                                                                        )),
                                                                                    }))}
                                                                                />
                                                                                <button
                                                                                    type="button"
                                                                                    className={iconButtonClass}
                                                                                    aria-label={tx('editor:removeItem')}
                                                                                    title={tx('editor:removeItem')}
                                                                                    onClick={() => updateVariant(session.id, variant.id, (current) => ({
                                                                                        ...current,
                                                                                        items: current.items.filter((candidate) => candidate.id !== item.id),
                                                                                    }))}
                                                                                >
                                                                                    <X className="h-4 w-4" />
                                                                                </button>
                                                                            </>
                                                                        )}
                                                                    </SortableItem>
                                                                ))}
                                                            </div>
                                                        </SortableList>
                                                        <button
                                                            type="button"
                                                            className={smallButtonClass}
                                                            onClick={() => updateVariant(session.id, variant.id, (current) => ({
                                                                ...current,
                                                                items: [...current.items, { id: createHabitId(), title: '' }],
                                                            }))}
                                                        >
                                                            <Plus className="h-3.5 w-3.5" />
                                                            {tx('editor:addItem')}
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}

                                            <button
                                                type="button"
                                                className={smallButtonClass}
                                                onClick={() => updateSession(session.id, (current) => {
                                                    const used = new Set(current.variants.flatMap((variant) => variant.days));
                                                    return {
                                                        ...current,
                                                        variants: [
                                                            ...current.variants,
                                                            { id: createHabitId(), days: ALL_DAYS.filter((day) => !used.has(day)), items: [] },
                                                        ],
                                                    };
                                                })}
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                {tx('editor:addVariant')}
                                            </button>
                                        </>
                                    )}
                                </SortableItem>
                            ))}
                        </div>
                    </SortableList>

                    <button
                        type="button"
                        className={smallButtonClass}
                        onClick={() => setDraft((current) => ({ ...current, sessions: [...current.sessions, createEmptySession()] }))}
                    >
                        <Plus className="h-3.5 w-3.5" />
                        {tx('editor:addSession')}
                    </button>
                </div>
            </div>

            <div className="space-y-2 border-t border-border px-4 py-3">
                {errors.length > 0 && (
                    <ul className="space-y-0.5 text-sm text-destructive" role="alert">
                        {errors.map((error) => <li key={error}>{tx(`error:${error}`)}</li>)}
                    </ul>
                )}
                <div className="flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-md border border-border px-3 py-1.5 text-sm transition-colors hover:bg-muted"
                    >
                        {tx('editor:cancel')}
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground transition-opacity hover:opacity-90"
                    >
                        {tx('editor:save')}
                    </button>
                </div>
            </div>
        </Dialog>
    );
}
