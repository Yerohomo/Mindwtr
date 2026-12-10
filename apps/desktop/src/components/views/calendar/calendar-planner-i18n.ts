import { useCallback } from 'react';
import { useLanguage } from '../../../contexts/language-context';

const en = {
    'panel:title': 'Plan tasks',
    'panel:expand': 'Expand planning panel',
    'panel:collapse': 'Collapse planning panel',
    'panel:hint': 'Drag a task onto an hour, a day or the All day row. Hold Alt while dropping on a day to set the due date instead.',
    'panel:dropToUnplan': 'Drop here to remove from calendar',
    'panel:resize': 'Drag to change the panel width. Double-click to reset it.',
    'scope:label': 'Show',
    'scope:unplanned': 'Unplanned',
    'scope:unplannedHint': 'Next actions with no start date from today on',
    'scope:all': 'All Next',
    'scope:allHint': 'All next actions, including planned ones',
    'savedFilters:label': 'Focus filters',
    'empty:unplanned': 'Every next action is planned.',
    'empty:all': 'No next actions.',
    'empty:filtered': 'No tasks match the search or filters.',
    'row:drag': 'Drag to plan',
    'row:open': 'Open task',
    'row:planned': 'Planned: {{date}}',
    'quick:today': 'Today',
    'quick:tomorrow': 'Tomorrow',
    'quick:planFor': 'Plan for {{date}}',
    'quick:schedule': 'Pick a free hour on {{date}}',
    'quick:unplan': 'Remove from calendar',
    'toast:planned': 'Planned for {{date}}',
};

export type CalendarPlannerTextKey = keyof typeof en;

const pl: Record<CalendarPlannerTextKey, string> = {
    'panel:title': 'Do zaplanowania',
    'panel:expand': 'Rozwiń panel planowania',
    'panel:collapse': 'Zwiń panel planowania',
    'panel:hint': 'Przeciągnij zadanie na godzinę, na dzień albo na wiersz „Cały dzień”. Przytrzymaj Alt przy upuszczaniu na dzień, aby zamiast tego ustawić termin.',
    'panel:dropToUnplan': 'Upuść tutaj, aby usunąć z kalendarza',
    'panel:resize': 'Przeciągnij, aby zmienić szerokość panelu. Kliknij dwukrotnie, aby przywrócić domyślną.',
    'scope:label': 'Pokaż',
    'scope:unplanned': 'Niezaplanowane',
    'scope:unplannedHint': 'Następne działania bez daty startu od dziś',
    'scope:all': 'Wszystkie Następne',
    'scope:allHint': 'Wszystkie następne działania, także zaplanowane',
    'savedFilters:label': 'Filtry Skupienia',
    'empty:unplanned': 'Wszystkie następne działania są zaplanowane.',
    'empty:all': 'Brak następnych działań.',
    'empty:filtered': 'Żadne zadanie nie pasuje do wyszukiwania ani filtrów.',
    'row:drag': 'Przeciągnij, aby zaplanować',
    'row:open': 'Otwórz zadanie',
    'row:planned': 'Zaplanowane: {{date}}',
    'quick:today': 'Dziś',
    'quick:tomorrow': 'Jutro',
    'quick:planFor': 'Zaplanuj na {{date}}',
    'quick:schedule': 'Wybierz wolną godzinę: {{date}}',
    'quick:unplan': 'Usuń z kalendarza',
    'toast:planned': 'Zaplanowano na {{date}}',
};

export type CalendarPlannerLanguage = 'pl' | 'en';

export const resolveCalendarPlannerLanguage = (language: string | undefined): CalendarPlannerLanguage => (
    language?.toLowerCase().startsWith('pl') ? 'pl' : 'en'
);

export function calendarPlannerText(
    language: CalendarPlannerLanguage,
    key: CalendarPlannerTextKey,
    params?: Record<string, string | number>,
): string {
    const template = (language === 'pl' ? pl : en)[key];
    if (!params) return template;
    return template.replace(/\{\{(\w+)\}\}/g, (match, name: string) => (
        name in params ? String(params[name]) : match
    ));
}

export type CalendarPlannerTranslator = (key: CalendarPlannerTextKey, params?: Record<string, string | number>) => string;

export function useCalendarPlannerText(): CalendarPlannerTranslator {
    const { language } = useLanguage();
    const lang = resolveCalendarPlannerLanguage(language);
    return useCallback<CalendarPlannerTranslator>((key, params) => calendarPlannerText(lang, key, params), [lang]);
}
