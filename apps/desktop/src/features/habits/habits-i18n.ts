import { useCallback, useMemo } from 'react';
import { useLanguage } from '../../contexts/language-context';

// The habits module keeps its own texts (Polish and English) so it does not touch
// the shared locale files and their coverage checks.
const en = {
    'nav': 'Habits',
    'panel.title': 'Habits',
    'panel.today': 'today {{marked}}/{{total}}',
    'panel.todayHint': 'Marked today / planned today',
    'panel.openView': 'Open habit calendar',
    'panel.nothingToday': 'No habits planned for today.',
    'panel.expand': 'Show habits',
    'panel.collapse': 'Hide habits',
    'bucket.morning': 'Morning',
    'bucket.afternoon': 'During the day',
    'bucket.evening': 'Evening',
    'bucket.anytime': 'Any time',
    'status.done': 'Done',
    'status.missed': 'Not done',
    'status.no_chance': 'No opportunity',
    'status.unmarked': 'Not marked',
    'status.none': 'Not planned',
    'status.future': 'Upcoming',
    'status.clear': 'Click again to clear',
    'backlog.title': 'Not marked: {{count}}',
    'backlog.hint': 'Sessions from the last {{days}} days without a status.',
    'backlog.show': 'Fill in',
    'backlog.hide': 'Hide',
    'details.items': 'Items',
    'details.note': 'Note',
    'details.notePlaceholder': 'How did it go?',
    'details.version': 'Version valid from {{date}}',
    'details.futureDay': 'This day has not come yet.',
    'details.notPlanned': 'Not planned on this day.',
    'details.toggle': 'Show items and note',
    'details.noItems': 'no items',
    'view.title': 'Habits',
    'view.newHabit': 'New habit',
    'view.today': 'Today',
    'view.prevMonth': 'Previous month',
    'view.nextMonth': 'Next month',
    'view.empty': 'Add your first habit. It will show up in Focus next to Today\'s Focus.',
    'view.monthEmpty': 'No habits in this month.',
    'view.selectDay': 'Click a day in the calendar to see what the habit looked like then and to change its status.',
    'view.habits': 'Your habits',
    'view.buildingFrame': 'Frame color for habits being built',
    'view.archived': 'Archived ({{count}})',
    'view.loadError': 'The habits file could not be read, so saving is turned off to keep it safe.',
    'view.retry': 'Try again',
    'view.saveError': 'Saving habits failed: {{message}}',
    'view.warning.recoveredFromTemp': 'Habits were restored from an unfinished save.',
    'view.warning.recoveredFromBackup': 'habits.json was damaged. Habits were restored from the latest daily backup; the damaged file was kept next to it.',
    'view.warning.corruptFileReset': 'habits.json was damaged and no backup was found. The damaged file was kept next to it.',
    'view.dismiss': 'Dismiss',
    'habit.edit': 'Edit',
    'habit.history': 'Version history',
    'habit.archive': 'Archive',
    'habit.building': 'Being built',
    'habit.restore': 'Restore',
    'habit.delete': 'Delete permanently',
    'habit.since': 'current version since {{date}}',
    'habit.sessions': '{{count}} sessions',
    'habit.deleteVersion': 'Delete this version',
    'habit.archiveConfirmTitle': 'Archive this habit?',
    'habit.archiveConfirmText': 'It will no longer be planned from today. Its history stays in the calendar.',
    'habit.deleteConfirmTitle': 'Delete this habit permanently?',
    'habit.deleteConfirmText': 'The habit and its whole history will be removed. This cannot be undone.',
    'habit.deleteVersionConfirmTitle': 'Delete this version?',
    'habit.deleteVersionConfirmText': 'Days covered by it will show the previous version.',
    'drag.handle': 'Drag to reorder',
    'editor.newTitle': 'New habit',
    'editor.editTitle': 'Edit habit',
    'editor.name': 'Name',
    'editor.namePlaceholder': 'e.g. Workout',
    'editor.color': 'Color',
    'editor.customColor': 'Custom color',
    'editor.colorDefault': 'Default color',
    'editor.colorApply': 'OK',
    'editor.validFrom': 'Valid from',
    'editor.validFromNew': 'The habit starts on this day.',
    'editor.validFromEdit': 'Changes apply from this day. Earlier days keep the previous version. Name and color change everywhere.',
    'editor.building': 'I am building this habit',
    'editor.buildingHint': 'The habit gets a frame in Focus and in Habits. The frame color is set in Habits.',
    'editor.sessions': 'Sessions',
    'editor.sessionsHint': 'A session gets its own status each day, e.g. a morning and an evening workout.',
    'editor.sessionLabel': 'Session name',
    'editor.sessionLabelPlaceholder': 'e.g. Morning',
    'editor.time': 'Time',
    'editor.removeSession': 'Remove session',
    'editor.addSession': 'Add session',
    'editor.variant': 'Days',
    'editor.variantsHint': 'Use several day variants when the content differs, e.g. weekdays and weekend.',
    'editor.addVariant': 'Add day variant',
    'editor.removeVariant': 'Remove variant',
    'editor.items': 'Items (optional)',
    'editor.itemPlaceholder': 'e.g. Push-ups 3×15',
    'editor.addItem': 'Add item',
    'editor.removeItem': 'Remove item',
    'editor.cancel': 'Cancel',
    'editor.save': 'Save',
    'error.nameRequired': 'Enter a name.',
    'error.validFromRequired': 'Pick the date the change applies from.',
    'error.sessionRequired': 'Add at least one session.',
    'error.sessionDaysRequired': 'Every session needs at least one day.',
    'error.overlappingDays': 'A day can belong to only one variant of a session.',
    'error.sessionLabelRequired': 'With more than one session, give each a name or a time.',
    'confirm.cancel': 'Cancel',
} as const;

export type HabitsTextKey = keyof typeof en;

const pl: Record<HabitsTextKey, string> = {
    'nav': 'Nawyki',
    'panel.title': 'Nawyki',
    'panel.today': 'dziś {{marked}}/{{total}}',
    'panel.todayHint': 'Oznaczone dziś / zaplanowane na dziś',
    'panel.openView': 'Otwórz kalendarz nawyków',
    'panel.nothingToday': 'Na dziś nie zaplanowano nawyków.',
    'panel.expand': 'Pokaż nawyki',
    'panel.collapse': 'Ukryj nawyki',
    'bucket.morning': 'Rano',
    'bucket.afternoon': 'W ciągu dnia',
    'bucket.evening': 'Wieczór',
    'bucket.anytime': 'O dowolnej porze',
    'status.done': 'Wykonane',
    'status.missed': 'Niewykonane',
    'status.no_chance': 'Brak okazji',
    'status.unmarked': 'Nieoznaczone',
    'status.none': 'Niezaplanowane',
    'status.future': 'Przyszły dzień',
    'status.clear': 'Kliknij ponownie, aby wyczyścić',
    'backlog.title': 'Nieoznaczone: {{count}}',
    'backlog.hint': 'Sesje z ostatnich {{days}} dni bez statusu.',
    'backlog.show': 'Uzupełnij',
    'backlog.hide': 'Ukryj',
    'details.items': 'Elementy',
    'details.note': 'Notatka',
    'details.notePlaceholder': 'Jak poszło?',
    'details.version': 'Wersja obowiązująca od {{date}}',
    'details.futureDay': 'Ten dzień jeszcze nie nadszedł.',
    'details.notPlanned': 'Tego dnia nawyk nie był zaplanowany.',
    'details.toggle': 'Pokaż elementy i notatkę',
    'details.noItems': 'bez elementów',
    'view.title': 'Nawyki',
    'view.newHabit': 'Nowy nawyk',
    'view.today': 'Dziś',
    'view.prevMonth': 'Poprzedni miesiąc',
    'view.nextMonth': 'Następny miesiąc',
    'view.empty': 'Dodaj pierwszy nawyk. Pojawi się w karcie Focus obok Dzisiejszego skupienia.',
    'view.monthEmpty': 'W tym miesiącu nie ma nawyków.',
    'view.selectDay': 'Kliknij dzień w kalendarzu, aby zobaczyć, jak wtedy wyglądał nawyk, i zmienić jego status.',
    'view.habits': 'Twoje nawyki',
    'view.buildingFrame': 'Kolor ramki wypracowywanych nawyków',
    'view.archived': 'Zarchiwizowane ({{count}})',
    'view.loadError': 'Nie udało się odczytać pliku z nawykami, więc zapis jest wyłączony, żeby go nie nadpisać.',
    'view.retry': 'Spróbuj ponownie',
    'view.saveError': 'Nie udało się zapisać nawyków: {{message}}',
    'view.warning.recoveredFromTemp': 'Nawyki odtworzono z niedokończonego zapisu.',
    'view.warning.recoveredFromBackup': 'Plik habits.json był uszkodzony. Nawyki odtworzono z najnowszej dziennej kopii, a uszkodzony plik zachowano obok.',
    'view.warning.corruptFileReset': 'Plik habits.json był uszkodzony i nie znaleziono kopii. Uszkodzony plik zachowano obok.',
    'view.dismiss': 'Zamknij',
    'habit.edit': 'Edytuj',
    'habit.history': 'Historia wersji',
    'habit.archive': 'Archiwizuj',
    'habit.building': 'Wypracowuję',
    'habit.restore': 'Przywróć',
    'habit.delete': 'Usuń trwale',
    'habit.since': 'obecna wersja od {{date}}',
    'habit.sessions': 'sesje: {{count}}',
    'habit.deleteVersion': 'Usuń tę wersję',
    'habit.archiveConfirmTitle': 'Zarchiwizować nawyk?',
    'habit.archiveConfirmText': 'Od dziś nie będzie planowany. Jego historia zostaje w kalendarzu.',
    'habit.deleteConfirmTitle': 'Usunąć nawyk na stałe?',
    'habit.deleteConfirmText': 'Nawyk i cała jego historia zostaną usunięte. Tego nie da się cofnąć.',
    'habit.deleteVersionConfirmTitle': 'Usunąć tę wersję?',
    'habit.deleteVersionConfirmText': 'Dni, których dotyczyła, pokażą poprzednią wersję.',
    'drag.handle': 'Przeciągnij, aby zmienić kolejność',
    'editor.newTitle': 'Nowy nawyk',
    'editor.editTitle': 'Edycja nawyku',
    'editor.name': 'Nazwa',
    'editor.namePlaceholder': 'np. Trening',
    'editor.color': 'Kolor',
    'editor.customColor': 'Własny kolor',
    'editor.colorDefault': 'Domyślny kolor',
    'editor.colorApply': 'OK',
    'editor.validFrom': 'Obowiązuje od',
    'editor.validFromNew': 'Od tego dnia nawyk będzie planowany.',
    'editor.validFromEdit': 'Zmiany obowiązują od tego dnia. Wcześniejsze dni zachowują poprzednią wersję. Nazwa i kolor zmieniają się wszędzie.',
    'editor.building': 'Wypracowuję ten nawyk',
    'editor.buildingHint': 'Nawyk dostaje ramkę w karcie Focus i w Nawykach. Kolor ramki ustawiasz w Nawykach.',
    'editor.sessions': 'Sesje',
    'editor.sessionsHint': 'Każda sesja ma własny status danego dnia, np. trening poranny i wieczorny.',
    'editor.sessionLabel': 'Nazwa sesji',
    'editor.sessionLabelPlaceholder': 'np. Rano',
    'editor.time': 'Godzina',
    'editor.removeSession': 'Usuń sesję',
    'editor.addSession': 'Dodaj sesję',
    'editor.variant': 'Dni',
    'editor.variantsHint': 'Kilka wariantów dni przydaje się, gdy treść jest różna, np. w dni powszednie i w weekend.',
    'editor.addVariant': 'Dodaj wariant dni',
    'editor.removeVariant': 'Usuń wariant',
    'editor.items': 'Elementy (opcjonalnie)',
    'editor.itemPlaceholder': 'np. Pompki 3×15',
    'editor.addItem': 'Dodaj element',
    'editor.removeItem': 'Usuń element',
    'editor.cancel': 'Anuluj',
    'editor.save': 'Zapisz',
    'error.nameRequired': 'Podaj nazwę.',
    'error.validFromRequired': 'Wybierz datę, od której obowiązuje zmiana.',
    'error.sessionRequired': 'Dodaj co najmniej jedną sesję.',
    'error.sessionDaysRequired': 'Każda sesja potrzebuje co najmniej jednego dnia.',
    'error.overlappingDays': 'Dzień może należeć tylko do jednego wariantu sesji.',
    'error.sessionLabelRequired': 'Przy kilku sesjach nadaj każdej nazwę lub godzinę.',
    'confirm.cancel': 'Anuluj',
};

export type HabitsLanguage = 'pl' | 'en';

export const resolveHabitsLanguage = (language: string | undefined): HabitsLanguage => (
    language?.toLowerCase().startsWith('pl') ? 'pl' : 'en'
);

export function habitsText(language: HabitsLanguage, key: HabitsTextKey, params?: Record<string, string | number>): string {
    const template = (language === 'pl' ? pl : en)[key];
    if (!params) return template;
    return template.replace(/\{\{(\w+)\}\}/g, (match, name: string) => (
        name in params ? String(params[name]) : match
    ));
}

export const getHabitsNavLabel = (language: string | undefined): string => habitsText(resolveHabitsLanguage(language), 'nav');

export type HabitsTranslator = (key: HabitsTextKey, params?: Record<string, string | number>) => string;

export function useHabitsText() {
    const { language } = useLanguage();
    const lang = resolveHabitsLanguage(language);
    const tx = useCallback<HabitsTranslator>((key, params) => habitsText(lang, key, params), [lang]);
    return useMemo(() => {
        const locale = lang === 'pl' ? 'pl-PL' : 'en-GB';
        return {
            tx,
            lang,
            locale,
            // Short weekday names, Monday first.
            weekdayShort: [1, 2, 3, 4, 5, 6, 7].map((day) => (
                new Date(2024, 0, day, 12).toLocaleDateString(locale, { weekday: 'short' })
            )),
            formatDate: (iso: string) => {
                const [year, month, day] = iso.split('-').map(Number);
                return new Date(year, month - 1, day, 12).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
            },
            formatShortDay: (iso: string) => {
                const [year, month, day] = iso.split('-').map(Number);
                return new Date(year, month - 1, day, 12).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'numeric' });
            },
            formatMonth: (year: number, month: number) => (
                new Date(year, month - 1, 1, 12).toLocaleDateString(locale, { month: 'long', year: 'numeric' })
            ),
        };
    }, [lang, tx]);
}
