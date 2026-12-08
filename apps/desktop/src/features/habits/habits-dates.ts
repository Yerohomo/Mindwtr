// Local calendar dates (YYYY-MM-DD) used by the habits module.
// All dates are local to the user's machine; no time zones are stored.

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (value: number): string => String(value).padStart(2, '0');

export function toIsoDate(date: Date): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayIso(now: Date = new Date()): string {
    return toIsoDate(now);
}

export function isIsoDate(value: unknown): value is string {
    if (typeof value !== 'string') return false;
    const match = ISO_DATE_PATTERN.exec(value);
    if (!match) return false;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(year, month - 1, day, 12);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

// Noon avoids DST edge cases when adding days.
export function parseIsoDate(iso: string): Date {
    const match = ISO_DATE_PATTERN.exec(iso);
    if (!match) return new Date(Number.NaN);
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
}

export function addDaysIso(iso: string, days: number): string {
    const date = parseIsoDate(iso);
    date.setDate(date.getDate() + days);
    return toIsoDate(date);
}

// ISO weekday: 1 = Monday ... 7 = Sunday.
export function isoWeekday(iso: string): number {
    const day = parseIsoDate(iso).getDay();
    return day === 0 ? 7 : day;
}

export function monthDates(year: number, month: number): string[] {
    const count = new Date(year, month, 0).getDate();
    const dates: string[] = [];
    for (let day = 1; day <= count; day += 1) {
        dates.push(`${year}-${pad(month)}-${pad(day)}`);
    }
    return dates;
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
    const index = year * 12 + (month - 1) + delta;
    return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function isValidTime(value: unknown): value is string {
    return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}
