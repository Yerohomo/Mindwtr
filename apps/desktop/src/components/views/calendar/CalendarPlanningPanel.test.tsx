import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { LanguageProvider } from '../../../contexts/language-context';
import { CalendarPlanningPanel } from './CalendarPlanningPanel';

const controller = {
    locale: 'en-US',
    openTaskFromCalendar: vi.fn(),
    planTaskForDay: vi.fn(async () => true),
    resolveText: (_key: string, fallback: string) => fallback,
    scheduleError: null,
    schedulePlanningTask: vi.fn(),
    selectedDate: null,
    t: (key: string) => key,
    updateTask: vi.fn(async () => ({ success: true })),
    weekStartsOn: 1,
} as unknown as Parameters<typeof CalendarPlanningPanel>[0]['controller'];

describe('CalendarPlanningPanel', () => {
    it('keeps the collapsed panel expandable at every width', () => {
        const onCollapsedChange = vi.fn();
        const { container } = render(
            <LanguageProvider>
                <CalendarPlanningPanel
                    controller={controller}
                    isCollapsed
                    onCollapsedChange={onCollapsedChange}
                    onUnplanTask={vi.fn()}
                />
            </LanguageProvider>
        );

        const aside = container.querySelector('aside');
        expect(aside).not.toBeNull();
        expect(aside!.className.split(' ')).not.toContain('hidden');

        fireEvent.click(screen.getByRole('button', { name: 'Expand planning panel' }));
        expect(onCollapsedChange).toHaveBeenCalledWith(false);
    });
});
