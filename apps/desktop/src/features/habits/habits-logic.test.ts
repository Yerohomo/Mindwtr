import { describe, expect, it } from 'vitest';
import { addDaysIso, isIsoDate, isoWeekday, monthDates, shiftMonth } from './habits-dates';
import {
    createEmptyHabitsData,
    DEFAULT_BUILDING_FRAME_COLOR,
    getBuildingFrameColor,
    normalizeHabitsData,
    resolveHabitColor,
    type Habit,
    type HabitsData,
} from './habits-model';
import {
    applyEntryChange,
    countProgress,
    deleteHabitVersion,
    draftFromHabit,
    findSlot,
    getBacklogSlots,
    getEffectiveVersion,
    getMonthRows,
    getSlotsForDate,
    getSlotTitle,
    getTimeBucket,
    moveItem,
    reorderHabits,
    setBuildingFrameColor,
    setHabitArchived,
    upsertHabitFromDraft,
    validateHabitDraft,
} from './habits-logic';

const NOW = '2026-12-01T08:00:00.000Z';

function trainingHabit(): Habit {
    return {
        id: 'h-training',
        name: 'Workout',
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
                        id: 's-morning',
                        label: 'Morning',
                        time: '07:00',
                        variants: [
                            { id: 'var-wd', days: [1, 2, 3, 4, 5], items: [{ id: 'i-push', title: 'Push-ups' }, { id: 'i-squat', title: 'Squats' }] },
                            { id: 'var-we', days: [6, 7], items: [{ id: 'i-run', title: '5 km run' }] },
                        ],
                    },
                    {
                        id: 's-evening',
                        label: 'Evening',
                        time: '19:00',
                        variants: [{ id: 'var-ev', days: [1, 2, 3, 4, 5], items: [{ id: 'i-stretch', title: 'Stretching' }] }],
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
    it('picks sessions and variants by weekday, in the order set in the editor', () => {
        const data = dataWith(trainingHabit());
        const monday = getSlotsForDate(data, '2026-12-07');
        expect(monday.map((slot) => slot.session.id)).toEqual(['s-morning', 's-evening']);
        expect(monday[0].variant.id).toBe('var-wd');

        const swapped = trainingHabit();
        swapped.versions[0].sessions = moveItem(swapped.versions[0].sessions, 1, 0);
        expect(getSlotsForDate(dataWith(swapped), '2026-12-07').map((slot) => slot.session.id)).toEqual(['s-evening', 's-morning']);

        const sunday = getSlotsForDate(data, '2026-12-06');
        expect(sunday.map((slot) => slot.session.id)).toEqual(['s-morning']);
        expect(sunday[0].variant.items[0].title).toBe('5 km run');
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
        expect(getSlotTitle(habit, version.sessions[0], version)).toBe('Workout · Morning');
        const single = { ...version, sessions: [{ ...version.sessions[0], label: '' }] };
        expect(getSlotTitle(habit, single.sessions[0], single)).toBe('Workout');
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
        draft.sessions[0].variants[0].items.push({ id: 'i-plank', title: 'Plank 60 s' });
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
        unchanged.name = 'Strength workout';
        data = upsertHabitFromDraft(data, 'h-training', unchanged, NOW);
        expect(data.habits[0].versions).toHaveLength(1);
        expect(data.habits[0].name).toBe('Strength workout');

        const first = draftFromHabit(data.habits[0], '2026-12-01');
        first.sessions[1].variants[0].items[0].title = 'Strecthing';
        data = upsertHabitFromDraft(data, 'h-training', first, NOW);
        const fix = draftFromHabit(data.habits[0], '2026-12-01');
        fix.sessions[1].variants[0].items[0].title = 'Stretching 15 min';
        data = upsertHabitFromDraft(data, 'h-training', fix, NOW);
        expect(data.habits[0].versions).toHaveLength(2);
        expect(findSlot(data, 'h-training', 's-evening', '2026-12-01')?.variant.items[0].title).toBe('Stretching 15 min');

        const removed = deleteHabitVersion(data, 'h-training', data.habits[0].versions[1].id, NOW);
        expect(removed.habits[0].versions).toHaveLength(1);
        expect(deleteHabitVersion(removed, 'h-training', 'v1', NOW).habits[0].versions).toHaveLength(1);
    });

    it('stores the description outside versions and drops it when empty', () => {
        let data = dataWith(trainingHabit());
        const withDescription = draftFromHabit(data.habits[0], '2026-12-07');
        expect(withDescription.description).toBe('');
        withDescription.description = '**Why:** more energy\n\n- warm up first  \n';
        data = upsertHabitFromDraft(data, 'h-training', withDescription, NOW);
        expect(data.habits[0].description).toBe('**Why:** more energy\n\n- warm up first');
        expect(data.habits[0].versions).toHaveLength(1);
        expect(draftFromHabit(data.habits[0], '2026-12-07').description).toBe(data.habits[0].description);

        const cleared = draftFromHabit(data.habits[0], '2026-12-07');
        cleared.description = '   \n ';
        data = upsertHabitFromDraft(data, 'h-training', cleared, NOW);
        expect(data.habits[0].description).toBeUndefined();

        const created = upsertHabitFromDraft(dataWith(), undefined, { ...withDescription, name: 'Reading' }, NOW);
        expect(created.habits[0].description).toBe('**Why:** more energy\n\n- warm up first');
    });

    it('validates drafts', () => {
        const draft = draftFromHabit(trainingHabit(), '2026-12-01');
        expect(validateHabitDraft(draft)).toEqual([]);
        draft.name = ' ';
        draft.sessions[0].variants[1].days = [5, 6, 7];
        draft.sessions[1].label = '';
        draft.sessions[1].time = undefined;
        expect(validateHabitDraft(draft).sort()).toEqual(['nameRequired', 'overlappingDays', 'sessionLabelRequired']);
    });

    it('creates new habits at the end of the list', () => {
        const data = upsertHabitFromDraft(dataWith(trainingHabit()), undefined, {
            name: 'Meditation', description: '', color: '#123abc', building: true, validFrom: '2026-12-07',
            sessions: [{ id: 's1', label: '', variants: [{ id: 'v', days: [1, 2, 3, 4, 5, 6, 7], items: [{ id: 'x', title: '  ' }] }] }],
        }, NOW);
        expect(data.habits[1].order).toBe(1);
        expect(data.habits[1].versions[0].sessions[0].variants[0].items).toEqual([]);
        expect(data.habits[1].building).toBe(true);
        expect(resolveHabitColor(data.habits[1].color)).toBe('#123abc');
        const moved = reorderHabits(data, [data.habits[1].id, 'h-training']);
        expect(getSlotsForDate(moved, '2026-12-07')[0].habit.name).toBe('Meditation');

        const notBuilding = draftFromHabit(moved.habits[1], '2026-12-07');
        notBuilding.building = false;
        const updated = upsertHabitFromDraft(moved, moved.habits[1].id, notBuilding, NOW);
        expect(updated.habits[1].building).toBeUndefined();
        expect(updated.habits[1].versions).toHaveLength(1);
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
        data = applyEntryChange(data, slot, { type: 'note', note: '  knee hurt ' }, NOW);
        expect(data.entries[0].note).toBe('knee hurt');
    });

    it('counts today progress', () => {
        let data = dataWith(trainingHabit());
        const slot = findSlot(data, 'h-training', 's-morning', '2026-12-07')!;
        data = applyEntryChange(data, slot, { type: 'status', status: 'missed' }, NOW);
        expect(countProgress(getSlotsForDate(data, '2026-12-07'))).toEqual({ marked: 1, total: 2 });
    });
});

describe('backlog and month', () => {
    it('lists unmarked sessions from the last days, newest first', () => {
        let data = dataWith(trainingHabit());
        expect(getBacklogSlots(data, '2026-12-08')).toHaveLength(12);
        const slot = findSlot(data, 'h-training', 's-morning', '2026-12-07')!;
        data = applyEntryChange(data, slot, { type: 'status', status: 'no_chance' }, NOW);
        expect(getBacklogSlots(data, '2026-12-08')).toHaveLength(11);
        expect(getBacklogSlots(data, '2026-12-08')[0].date).toBe('2026-12-07');
    });

    it('builds month rows with statuses and future days', () => {
        let data = dataWith(trainingHabit());
        const slot = findSlot(data, 'h-training', 's-morning', '2026-12-01')!;
        data = applyEntryChange(data, slot, { type: 'status', status: 'done' }, NOW);
        const rows = getMonthRows(data, 2026, 12, '2026-12-07');
        expect(rows.map((row) => row.title)).toEqual(['Workout · Morning', 'Workout · Evening']);
        const morning = rows[0].cells;
        expect(morning).toHaveLength(31);
        expect(morning[0].kind).toBe('done');
        expect(morning[1].kind).toBe('unmarked');
        expect(morning[10].kind).toBe('future');
        expect(rows[1].cells[5].kind).toBe('none');
    });

    it('moves list items for drag and drop', () => {
        expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
        expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
        expect(moveItem(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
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
            pauses: [{ id: 'p1', from: '2026-12-05' }],
            settings: { buildingFrameColor: 'not-a-color' },
        }, NOW) as HabitsData & { futureField?: unknown; pauses?: unknown };
        expect(data.futureField).toEqual({ keep: true });
        expect(data.pauses).toEqual([{ id: 'p1', from: '2026-12-05' }]);
        expect(data.habits).toHaveLength(1);
        expect(data.entries.map((entry) => entry.id)).toEqual(['e1', 'e3']);
        expect(data.entries[0].items).toEqual({ a: true });
        expect(data.entries[1].status).toBeUndefined();
        expect(getBuildingFrameColor(data)).toBe(DEFAULT_BUILDING_FRAME_COLOR);
        expect(getBuildingFrameColor(setBuildingFrameColor(data, '#ff0000'))).toBe('#ff0000');
        expect(normalizeHabitsData(null)).toEqual(createEmptyHabitsData());
    });

    it('keeps text descriptions and drops empty or invalid ones', () => {
        const description = (value: unknown) => normalizeHabitsData({ habits: [{ ...trainingHabit(), description: value }] }, NOW).habits[0].description;
        expect(description('Read **10** pages')).toBe('Read **10** pages');
        expect(description('  ')).toBeUndefined();
        expect(description(42)).toBeUndefined();
        expect(normalizeHabitsData({ habits: [trainingHabit()] }, NOW).habits[0].description).toBeUndefined();
    });

    it('accepts preset and custom colors and falls back to blue', () => {
        const habit = (color: unknown) => normalizeHabitsData({ habits: [{ ...trainingHabit(), color }] }, NOW).habits[0].color;
        expect(habit('green')).toBe('green');
        expect(habit('#AABBCC')).toBe('#aabbcc');
        expect(habit('purple-ish')).toBe('blue');
        expect(resolveHabitColor('green')).toBe('#22c55e');
    });
});
