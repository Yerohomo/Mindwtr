import { describe, expect, it } from 'vitest';
import { addDaysIso, isIsoDate, isoWeekday, monthDates, shiftMonth } from './habits-dates';
import { createEmptyHabitsData, normalizeHabitsData, type Habit, type HabitsData } from './habits-model';
import {
    addPause,
    applyEntryChange,
    countProgress,
    deleteHabitVersion,
    draftFromHabit,
    endPause,
    findSlot,
    getBacklogSlots,
    getEffectiveVersion,
    getMonthRows,
    getSlotsForDate,
    getSlotTitle,
    getTimeBucket,
    moveHabit,
    setHabitArchived,
    upsertHabitFromDraft,
    validateHabitDraft,
} from './habits-logic';

const NOW = '2026-12-01T08:00:00.000Z';

// Training: morning session with a weekday and a weekend variant,
// evening session on weekdays only.
function trainingHabit(): Habit {
    return {
        id: 'h-training',
        name: 'Trening',
        color: 'green',
        order: 0,
        createdAt: NOW,
        updatedAt: NOW,
        versions: [
            {
                id: 'v1',
                validFrom: '2026-11-01',
                createdAt: NOW,
                sessions: [
                    {
                        id: 's-evening',
                        label: 'Wieczór',
                        time: '19:00',
                        variants: [{ id: 'var-ev', days: [1, 2, 3, 4, 5], items: [{ id: 'i-stretch', title: 'Rozciąganie' }] }],
                    },
                    {
                        id: 's-morning',
                        label: 'Rano',
                        time: '07:00',
                        variants: [
                            { id: 'var-wd', days: [1, 2, 3, 4, 5], items: [{ id: 'i-push', title: 'Pompki' }, { id: 'i-squat', title: 'Przysiady' }] },
                            { id: 'var-we', days: [6, 7], items: [{ id: 'i-run', title: 'Bieg 5 km' }] },
                        ],
                    },
                ],
            },
        ],
    };
}

function dataWith(...habits: Habit[]): HabitsData {
    return { ...createEmptyHabitsData(), habits };
}

describe('habits dates', () => {
    it('computes ISO weekdays and month ranges', () => {
        expect(isoWeekday('2026-12-07')).toBe(1);
        expect(isoWeekday('2026-12-06')).toBe(7);
        expect(monthDates(2026, 2)).toHaveLength(28);
        expect(monthDates(2028, 2)).toHaveLength(29);
        expect(addDaysIso('2026-03-29', 1)).toBe('2026-03-30');
        expect(addDaysIso('2026-01-01', -1)).toBe('2025-12-31');
        expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
        expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
        expect(isIsoDate('2026-02-30')).toBe(false);
        expect(isIsoDate('2026-02-28')).toBe(true);
    });
});

describe('habit scheduling', () => {
    it('picks sessions and variants by weekday, ordered by time', () => {
        const data = dataWith(trainingHabit());
        const monday = getSlotsForDate(data, '2026-12-07');
        expect(monday.map((slot) => slot.session.id)).toEqual(['s-morning', 's-evening']);
        expect(monday[0].variant.id).toBe('var-wd');

        const sunday = getSlotsForDate(data, '2026-12-06');
        expect(sunday.map((slot) => slot.session.id)).toEqual(['s-morning']);
        expect(sunday[0].variant.items[0].title).toBe('Bieg 5 km');
    });

    it('does not schedule before the first version or after archiving', () => {
        const data = dataWith(trainingHabit());
        expect(getSlotsForDate(data, '2026-10-31')).toHaveLength(0);
        const archived = setHabitArchived(data, 'h-training', '2026-12-10', NOW);
        expect(getSlotsForDate(archived, '2026-12-09')).toHaveLength(2);
        expect(getSlotsForDate(archived, '2026-12-10')).toHaveLength(0);
    });

    it('titles sessions only when a habit has more than one or a label', () => {
        const habit = trainingHabit();
        const version = habit.versions[0];
        expect(getSlotTitle(habit, version.sessions[1], version)).toBe('Trening · Rano');
        const single = { ...version, sessions: [{ ...version.sessions[0], label: '' }] };
        expect(getSlotTitle(habit, single.sessions[0], single)).toBe('Trening');
    });

    it('groups times into buckets', () => {
        expect(getTimeBucket('07:00')).toBe('morning');
        expect(getTimeBucket('13:30')).toBe('afternoon');
        expect(getTimeBucket('19:00')).toBe('evening');
        expect(getTimeBucket(undefined)).toBe('anytime');
    });
});

describe('habit versions', () => {
    it('creates a new version from a date and keeps history', () => {
        let data = dataWith(trainingHabit());
        const draft = draftFromHabit(data.habits[0], '2026-11-16');
        draft.sessions[1].variants[0].items.push({ id: 'i-plank', title: 'Plank 60 s' });
        data = upsertHabitFromDraft(data, 'h-training', draft, NOW);

        const habit = data.habits[0];
        expect(habit.versions.map((version) => version.validFrom)).toEqual(['2026-11-01', '2026-11-16']);
        expect(getEffectiveVersion(habit, '2026-11-15')?.id).toBe('v1');
        const before = findSlot(data, 'h-training', 's-morning', '2026-11-13');
        const after = findSlot(data, 'h-training', 's-morning', '2026-11-16');
        expect(before?.variant.items).toHaveLength(2);
        expect(after?.variant.items).toHaveLength(3);
    });

    it('replaces a version with the same date and skips unchanged content', () => {
        let data = dataWith(trainingHabit());
        const unchanged = draftFromHabit(data.habits[0], '2026-12-01');
        unchanged.name = 'Trening siłowy';
        data = upsertHabitFromDraft(data, 'h-training', unchanged, NOW);
        expect(data.habits[0].versions).toHaveLength(1);
        expect(data.habits[0].name).toBe('Trening siłowy');

        const first = draftFromHabit(data.habits[0], '2026-12-01');
        first.sessions[0].variants[0].items[0].title = 'Rozciagnie';
        data = upsertHabitFromDraft(data, 'h-training', first, NOW);
        const fix = draftFromHabit(data.habits[0], '2026-12-01');
        fix.sessions[0].variants[0].items[0].title = 'Rozciąganie 15 min';
        data = upsertHabitFromDraft(data, 'h-training', fix, NOW);
        expect(data.habits[0].versions).toHaveLength(2);
        expect(findSlot(data, 'h-training', 's-evening', '2026-12-01')?.variant.items[0].title).toBe('Rozciąganie 15 min');

        const removed = deleteHabitVersion(data, 'h-training', data.habits[0].versions[1].id, NOW);
        expect(removed.habits[0].versions).toHaveLength(1);
        expect(deleteHabitVersion(removed, 'h-training', 'v1', NOW).habits[0].versions).toHaveLength(1);
    });

    it('validates drafts', () => {
        const draft = draftFromHabit(trainingHabit(), '2026-12-01');
        expect(validateHabitDraft(draft)).toEqual([]);
        draft.name = ' ';
        draft.sessions[1].variants[1].days = [5, 6, 7];
        draft.sessions[0].label = '';
        draft.sessions[0].time = undefined;
        expect(validateHabitDraft(draft).sort()).toEqual(['nameRequired', 'overlappingDays', 'sessionLabelRequired']);
    });

    it('creates new habits at the end of the list', () => {
        const data = upsertHabitFromDraft(dataWith(trainingHabit()), undefined, {
            name: 'Medytacja', color: 'violet', validFrom: '2026-12-07',
            sessions: [{ id: 's1', label: '', variants: [{ id: 'v', days: [1, 2, 3, 4, 5, 6, 7], items: [{ id: 'x', title: '  ' }] }] }],
        }, NOW);
        expect(data.habits[1].order).toBe(1);
        expect(data.habits[1].versions[0].sessions[0].variants[0].items).toEqual([]);
        const moved = moveHabit(data, data.habits[1].id, -1, '2026-12-07');
        expect(getSlotsForDate(moved, '2026-12-07')[0].habit.name).toBe('Medytacja');
    });
});

describe('habit entries', () => {
    it('sets, changes and clears statuses', () => {
        let data = dataWith(trainingHabit());
        const slot = findSlot(data, 'h-training', 's-evening', '2026-12-07')!;
        data = applyEntryChange(data, slot, { type: 'status', status: 'no_chance' }, NOW);
        expect(data.entries).toHaveLength(1);
        expect(data.entries[0]).toMatchObject({ status: 'no_chance', versionId: 'v1', date: '2026-12-07' });
        data = applyEntryChange(data, slot, { type: 'status', status: null }, NOW);
        expect(data.entries).toHaveLength(0);
    });

    it('marks done once every item is ticked and keeps notes', () => {
        let data = dataWith(trainingHabit());
        const slot = findSlot(data, 'h-training', 's-morning', '2026-12-07')!;
        data = applyEntryChange(data, slot, { type: 'toggleItem', itemId: 'i-push' }, NOW);
        expect(data.entries[0].status).toBeUndefined();
        data = applyEntryChange(data, slot, { type: 'toggleItem', itemId: 'i-squat' }, NOW);
        expect(data.entries[0].status).toBe('done');
        data = applyEntryChange(data, slot, { type: 'note', note: '  bolało kolano ' }, NOW);
        expect(data.entries[0].note).toBe('bolało kolano');
    });

    it('counts today progress without paused sessions', () => {
        let data = dataWith(trainingHabit());
        const slot = findSlot(data, 'h-training', 's-morning', '2026-12-07')!;
        data = applyEntryChange(data, slot, { type: 'status', status: 'missed' }, NOW);
        expect(countProgress(getSlotsForDate(data, '2026-12-07'))).toEqual({ marked: 1, total: 2 });
    });
});

describe('pauses and backlog', () => {
    it('lists unmarked sessions from the last days and skips paused days', () => {
        let data = dataWith(trainingHabit());
        // 2026-12-08 is a Tuesday; the last 7 days hold 5 weekdays (2 sessions) and a weekend (1 session).
        expect(getBacklogSlots(data, '2026-12-08')).toHaveLength(12);
        data = addPause(data, { from: '2026-12-05', to: '2026-12-06' }, NOW);
        expect(getBacklogSlots(data, '2026-12-08')).toHaveLength(10);
        const slot = findSlot(data, 'h-training', 's-morning', '2026-12-07')!;
        data = applyEntryChange(data, slot, { type: 'status', status: 'done' }, NOW);
        expect(getBacklogSlots(data, '2026-12-08')).toHaveLength(9);
        expect(getBacklogSlots(data, '2026-12-08')[0].date).toBe('2026-12-07');
    });

    it('ends open pauses and drops pauses that have not started', () => {
        let data = addPause(dataWith(trainingHabit()), { habitId: 'h-training', from: '2026-12-01' }, NOW);
        data = endPause(data, data.pauses[0].id, '2026-12-05');
        expect(data.pauses[0].to).toBe('2026-12-05');
        data = addPause(data, { from: '2026-12-20' }, NOW);
        data = endPause(data, data.pauses[1].id, '2026-12-10');
        expect(data.pauses).toHaveLength(1);
    });

    it('builds month rows with statuses, pauses and future days', () => {
        let data = dataWith(trainingHabit());
        data = addPause(data, { from: '2026-12-03', to: '2026-12-03' }, NOW);
        const slot = findSlot(data, 'h-training', 's-morning', '2026-12-01')!;
        data = applyEntryChange(data, slot, { type: 'status', status: 'done' }, NOW);
        const rows = getMonthRows(data, 2026, 12, '2026-12-07');
        expect(rows.map((row) => row.title)).toEqual(['Trening · Rano', 'Trening · Wieczór']);
        const morning = rows[0].cells;
        expect(morning).toHaveLength(31);
        expect(morning[0].kind).toBe('done');
        expect(morning[1].kind).toBe('unmarked');
        expect(morning[2].kind).toBe('paused');
        expect(morning[10].kind).toBe('future');
        expect(rows[1].cells[5].kind).toBe('none');
    });
});

describe('normalizeHabitsData', () => {
    it('drops malformed records and keeps unknown fields', () => {
        const data = normalizeHabitsData({
            schemaVersion: 1,
            futureField: { keep: true },
            habits: [trainingHabit(), { id: '' }, 'junk'],
            entries: [
                { id: 'e1', habitId: 'h-training', sessionId: 's-morning', date: '2026-12-01', status: 'done', items: { a: true, b: false } },
                { id: 'e2', habitId: 'h-training', sessionId: 's-morning', date: 'bad', status: 'done' },
                { id: 'e3', habitId: 'h-training', sessionId: 's-morning', date: '2026-12-02', status: 'weird' },
            ],
            pauses: [{ id: 'p1', from: '2026-12-05', to: '2026-12-01' }],
        }, NOW) as HabitsData & { futureField?: unknown };
        expect(data.futureField).toEqual({ keep: true });
        expect(data.habits).toHaveLength(1);
        expect(data.entries.map((entry) => entry.id)).toEqual(['e1', 'e3']);
        expect(data.entries[0].items).toEqual({ a: true });
        expect(data.entries[1].status).toBeUndefined();
        expect(data.pauses[0].to).toBeUndefined();
        expect(normalizeHabitsData(null)).toEqual(createEmptyHabitsData());
    });
});
