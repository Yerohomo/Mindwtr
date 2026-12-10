import { describe, expect, it } from 'vitest';

import {
    CALENDAR_PLANNER_MAX_WIDTH,
    CALENDAR_PLANNER_MIN_WIDTH,
    clampCalendarPlannerWidth,
} from './calendar-planner-resize';

describe('clampCalendarPlannerWidth', () => {
    it('keeps the panel width between the minimum and the maximum', () => {
        expect(clampCalendarPlannerWidth(100)).toBe(CALENDAR_PLANNER_MIN_WIDTH);
        expect(clampCalendarPlannerWidth(5000)).toBe(CALENDAR_PLANNER_MAX_WIDTH);
        expect(clampCalendarPlannerWidth(420.6)).toBe(421);
    });
});
