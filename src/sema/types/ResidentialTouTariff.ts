import { z } from 'zod';
import { ElectricUtility } from '../enums/ElectricUtility';
import { HolidayObservance } from '../enums/HolidayObservance';
import { DayOfWeek } from '../enums/DayOfWeek';
import { HttpsUrl, IanaTimezoneStr, IsoDate, LeftRightDot } from '../formats';
import { GregorianHoliday } from './GregorianHoliday';
import { TouDeliveryPrice } from './TouDeliveryPrice';
import { TouPeriodSchedule } from './TouPeriodSchedule';
import { TouSeason } from './TouSeason';

/** Sema: https://schemas.electricity.works/types/residential.tou.tariff/000 */
export const ResidentialTouTariff = z
    .strictObject({
        Alias: LeftRightDot,
        DisplayName: z.string(),
        Utility: ElectricUtility,
        EffectiveDate: IsoDate,
        SourceUrl: HttpsUrl,
        TimezoneStr: IanaTimezoneStr,
        Seasons: z.array(TouSeason),
        Periods: z.array(TouPeriodSchedule),
        DeliveryPrices: z.array(TouDeliveryPrice),
        Holidays: z.array(GregorianHoliday),
        HolidayObservance: HolidayObservance,
        HolidayReadAs: DayOfWeek,
        TypeName: z.literal('residential.tou.tariff'),
        Version: z.literal('000'),
    })
    .refine(checkAxiom1, {
        message: 'Axiom 1 (PerDayWindowNonOverlap) failed: two windows overlap on one day',
        path: ['Periods'],
    })
    .refine(checkAxiom2, {
        message: 'Axiom 2 (OffPeakHasNoWindows) failed: the OffPeak entry has windows',
        path: ['Periods'],
    })
    .refine(checkAxiom3, {
        message: 'Axiom 3 (OnePeriodPerRung) failed: two Periods entries share a Period',
        path: ['Periods'],
    })
    .refine(checkAxiom4, {
        message: 'Axiom 4 (SeasonsCoverTheYear) failed: the seasons do not tile the leap year',
        path: ['Seasons'],
    })
    .refine(checkAxiom5, {
        message: 'Axiom 5 (PricesComplete) failed: not exactly one price per season and period',
        path: ['DeliveryPrices'],
    })
    .refine(checkAxiom6, {
        message: 'Axiom 6 (NoDuplicateHolidays) failed: two holidays resolve to one date',
        path: ['Holidays'],
    })
    .refine(checkAxiom7, {
        message: 'Axiom 7 (AliasNamesTheUtility) failed: the first segment of Alias is not the utility, lowercased',
        path: ['Alias'],
    });
export type ResidentialTouTariff = z.infer<typeof ResidentialTouTariff>;

type Window = { Start: string; End: string; Days: string[] };
type Shape = {
    Alias: string;
    Utility: string;
    Seasons: { Name: string; Start: string; End: string }[];
    Periods: { Period: string; Windows: Window[] }[];
    DeliveryPrices: { Season: string; Period: string }[];
    Holidays: { MonthDay?: string; Month?: number; Weekday?: string; Ordinal?: number }[];
};

function checkAxiom1(t: Shape): boolean {
    const byDay = new Map<string, Window[]>();
    for (const p of t.Periods) {
        for (const w of p.Windows) {
            for (const d of w.Days) byDay.set(d, [...(byDay.get(d) ?? []), w]);
        }
    }
    for (const windows of byDay.values()) {
        const sorted = [...windows].sort((a, b) => a.Start.localeCompare(b.Start));
        for (let i = 1; i < sorted.length; i++) {
            if (sorted[i].Start < sorted[i - 1].End) return false;
        }
    }
    return true;
}

function checkAxiom2(t: Shape): boolean {
    return t.Periods.every((p) => p.Period !== 'OffPeak' || p.Windows.length === 0);
}

function checkAxiom3(t: Shape): boolean {
    return new Set(t.Periods.map((p) => p.Period)).size === t.Periods.length;
}

/** The leap year the axiom counts on; its 366 days as month-day strings. */
const LEAP_YEAR = 2024;
function leapYearDays(): string[] {
    const days: string[] = [];
    for (let d = new Date(Date.UTC(LEAP_YEAR, 0, 1)); d.getUTCFullYear() === LEAP_YEAR; d.setUTCDate(d.getUTCDate() + 1)) {
        days.push(monthDay(d));
    }
    return days;
}

function monthDay(d: Date): string {
    return `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

/** Whether a month-day falls in a season whose Start and End are inclusive
 *  and may wrap the year end. */
function inSeason(day: string, s: { Start: string; End: string }): boolean {
    return s.Start <= s.End ? s.Start <= day && day <= s.End : day >= s.Start || day <= s.End;
}

function checkAxiom4(t: Shape): boolean {
    return leapYearDays().every((day) => t.Seasons.filter((s) => inSeason(day, s)).length === 1);
}

function checkAxiom5(t: Shape): boolean {
    const seasons = new Set(t.Seasons.map((s) => s.Name));
    const periods = new Set(t.Periods.map((p) => p.Period));
    const keys = t.DeliveryPrices.map((p) => `${p.Season}|${p.Period}`);
    if (!t.DeliveryPrices.every((p) => seasons.has(p.Season) && periods.has(p.Period))) return false;
    if (new Set(keys).size !== keys.length) return false;
    return keys.length === seasons.size * periods.size;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The date a holiday rule names in a year, before the observance shift. */
export function holidayDate(h: Shape['Holidays'][number], year: number): Date | null {
    if (h.MonthDay !== undefined) {
        const [m, d] = h.MonthDay.split('-').map(Number);
        return new Date(Date.UTC(year, m - 1, d));
    }
    if (h.Month === undefined || h.Weekday === undefined || h.Ordinal === undefined) return null;
    const weekday = WEEKDAYS.indexOf(h.Weekday);
    const first = new Date(Date.UTC(year, h.Month - 1, 1));
    const offset = (weekday - first.getUTCDay() + 7) % 7;
    let day = 1 + offset + 7 * (h.Ordinal - 1);
    const daysInMonth = new Date(Date.UTC(year, h.Month, 0)).getUTCDate();
    if (h.Ordinal === 5) {
        while (day + 7 <= daysInMonth) day += 7;
        while (day > daysInMonth) day -= 7;
    }
    return new Date(Date.UTC(year, h.Month - 1, day));
}

/** Seven consecutive years from the leap year cover every weekday-to-date
 *  alignment the ordinal rules can take. */
function checkAxiom6(t: Shape): boolean {
    for (let year = LEAP_YEAR; year < LEAP_YEAR + 7; year++) {
        const dates = t.Holidays.map((h) => holidayDate(h, year)?.toISOString() ?? '');
        if (new Set(dates).size !== dates.length) return false;
    }
    return true;
}

function checkAxiom7(t: Shape): boolean {
    return t.Alias.split('.')[0] === t.Utility.toLowerCase();
}
