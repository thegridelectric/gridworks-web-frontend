import { DateTime } from "luxon";
import type { Shape } from "plotly.js";
import GridWorksApi from "../_util/GridWorksApi";
import type { DayOfWeek } from "../sema/enums/DayOfWeek";
import type { TouPeriod } from "../sema/enums/TouPeriod";
import type { AnyHouseSummary } from "../sema/types/AnyHouseSummary";
import { layoutTariff as tariffOfLayout } from "../sema/types/AnyLayoutLite";
import type { GregorianHoliday } from "../sema/types/GregorianHoliday";
import { ResidentialTouTariff } from "../sema/types/ResidentialTouTariff";
import { formatForDisplay } from "./plot-configs";

export { ResidentialTouTariff };

/** The fleet's tariff from the backend. */
export async function fetchTouTariff(): Promise<ResidentialTouTariff> {
    const res = await GridWorksApi.get<unknown>("/api/v2/tou-tariff/current");
    return ResidentialTouTariff.parse(res.data);
}

/** The tariff the house's layout states; null for a layout version with
 *  none. */
export function layoutTariff(summary: AnyHouseSummary | undefined): ResidentialTouTariff | null {
    const layout = summary?.Layout;
    return layout ? (tariffOfLayout(layout) ?? null) : null;
}

/** The tariff the house is billed on: its layout's, else the fleet's one
 *  tariff. The fleet fallback stands in for a house whose latest layout is
 *  older than 015 and retires when every house's layout states its
 *  `Tariff`. */
export async function tariffForHouse(summary: AnyHouseSummary | undefined): Promise<ResidentialTouTariff> {
    return layoutTariff(summary) ?? await fetchTouTariff();
}

const WEEKDAYS: DayOfWeek[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** The date a holiday rule resolves to in `year`, in the tariff's zone,
 *  before observance. Ordinals 1 to 4 count from the month's first such
 *  weekday; 5 is the month's last one (`month.weekday.ordinal`). */
function holidayDate(rule: GregorianHoliday, year: number, zone: string): DateTime {
    if (rule.MonthDay !== undefined) {
        const [month, day] = rule.MonthDay.split("-").map(Number);
        return DateTime.fromObject({ year, month, day }, { zone });
    }
    const wanted = WEEKDAYS.indexOf(rule.Weekday!) + 1;
    if (rule.Ordinal === 5) {
        const last = DateTime.fromObject({ year, month: rule.Month! }, { zone }).endOf("month").startOf("day");
        return last.minus({ days: (last.weekday - wanted + 7) % 7 });
    }
    const first = DateTime.fromObject({ year, month: rule.Month!, day: 1 }, { zone });
    const offset = (wanted - first.weekday + 7) % 7;
    return first.plus({ days: offset + 7 * (rule.Ordinal! - 1) });
}

/** The day a holiday is observed: its date shifted by the tariff's
 *  `HolidayObservance`. */
function observedDate(tariff: ResidentialTouTariff, rule: GregorianHoliday, year: number): DateTime {
    const date = holidayDate(rule, year, tariff.TimezoneStr);
    switch (tariff.HolidayObservance) {
        case "SundayToMonday":
            return date.weekday === 7 ? date.plus({ days: 1 }) : date;
        case "SaturdayToFridaySundayToMonday":
            return date.weekday === 7 ? date.plus({ days: 1 }) : date.weekday === 6 ? date.minus({ days: 1 }) : date;
        default:
            return date;
    }
}

/** Whether the day `at` falls on, in the tariff's zone, is one of the
 *  tariff's observed holidays. */
export function isHoliday(tariff: ResidentialTouTariff, at: DateTime): boolean {
    const local = at.setZone(tariff.TimezoneStr);
    return tariff.Holidays.some((rule) => observedDate(tariff, rule, local.year).hasSame(local, "day"));
}

/** The day of the week the tariff reads `at` as: `HolidayReadAs` on an
 *  observed holiday, else the calendar weekday in the tariff's zone. */
export function readAsDay(tariff: ResidentialTouTariff, at: DateTime): DayOfWeek {
    if (isHoliday(tariff, at)) return tariff.HolidayReadAs;
    return WEEKDAYS[at.setZone(tariff.TimezoneStr).weekday - 1];
}

/** The season whose month-day bounds contain `at`; a season that wraps the
 *  year end (`11-01` to `02-29`) contains both tails. */
export function seasonAt(tariff: ResidentialTouTariff, at: DateTime): string {
    const monthDay = at.setZone(tariff.TimezoneStr).toFormat("MM-dd");
    const season = tariff.Seasons.find((s) =>
        s.Start <= s.End ? s.Start <= monthDay && monthDay <= s.End : monthDay >= s.Start || monthDay <= s.End,
    );
    if (season === undefined) throw new Error(`${tariff.Alias}: no season contains ${monthDay}`);
    return season.Name;
}

/** The period the hour starting at `at` is billed in: the rung whose
 *  window covers `at`'s wall clock on the day it is read as, `OffPeak`
 *  when none does. */
export function periodAt(tariff: ResidentialTouTariff, at: DateTime): TouPeriod {
    const local = at.setZone(tariff.TimezoneStr);
    const day = readAsDay(tariff, at);
    const hhmm = local.toFormat("HH:mm");
    for (const schedule of tariff.Periods) {
        for (const window of schedule.Windows) {
            if (window.Days.includes(day) && window.Start <= hhmm && hhmm < window.End) return schedule.Period;
        }
    }
    return "OffPeak";
}

/** The tariff's delivery price for a season and period, USD/MWh. */
export function deliveryPriceUsdMwh(tariff: ResidentialTouTariff, season: string, period: TouPeriod): number {
    const price = tariff.DeliveryPrices.find((p) => p.Season === season && p.Period === period);
    if (price === undefined) throw new Error(`${tariff.Alias}: no ${period} delivery price in ${season}`);
    return price.UsdPerMwh;
}

/** What the hour starting at `at` pays in delivery over an off-peak hour
 *  of the same season, USD/MWh: its period's price less the season's
 *  `OffPeak` price. Zero in an off-peak hour, and on a holiday wherever
 *  the day it is read as is off-peak. */
export function deliveryPremiumUsdMwh(tariff: ResidentialTouTariff, at: DateTime): number {
    const season = seasonAt(tariff, at);
    return deliveryPriceUsdMwh(tariff, season, periodAt(tariff, at)) - deliveryPriceUsdMwh(tariff, season, "OffPeak");
}

/** The prices with each step's delivery premium taken out, so every step
 *  reads as if it paid the off-peak delivery charge: the price variation
 *  shows at one scale and the on-peak hours are the bands. `stepStartS[i]`
 *  is the start of the step `pricesUsdMwh[i]` prices. */
export function flatDeliveryPrices(tariff: ResidentialTouTariff, stepStartS: number[], pricesUsdMwh: number[]): number[] {
    return pricesUsdMwh.map((price, i) => price - deliveryPremiumUsdMwh(tariff, DateTime.fromSeconds(stepStartS[i])));
}

/** The on-peak spans inside [start, end]: each day's `OnPeak` windows on
 *  the day it is read as, in the tariff's zone, clipped to the range. */
export function onPeakSpans(tariff: ResidentialTouTariff, start: DateTime, end: DateTime): [DateTime, DateTime][] {
    const spans: [DateTime, DateTime][] = [];
    const onPeak = tariff.Periods.find((p) => p.Period === "OnPeak");
    if (onPeak === undefined) return spans;
    let day = start.setZone(tariff.TimezoneStr).startOf("day");
    const last = end.setZone(tariff.TimezoneStr);
    while (day <= last) {
        const readAs = readAsDay(tariff, day);
        for (const window of onPeak.Windows) {
            if (!window.Days.includes(readAs)) continue;
            const spanStart = DateTime.max(atWallClock(day, window.Start), start);
            const spanEnd = DateTime.min(atWallClock(day, window.End), end);
            if (spanStart < spanEnd) spans.push([spanStart, spanEnd]);
        }
        day = day.plus({ days: 1 });
    }
    return spans;
}

/** The one fill for an on-peak hour wherever the page marks one: the
 *  price panel's bands, the FLO plot's bands and the horizon bars. */
export const ON_PEAK_FILL = "rgba(255, 182, 193, 0.35)";

/** The tariff's on-peak hours as light pink blocks behind a plot's
 *  traces, on its first time axis, over the full height of the plot or
 *  of the one y axis `yref` names. */
export function onPeakShapes(tariff: ResidentialTouTariff, start: DateTime, end: DateTime, yref: "paper" | "y domain" = "paper"): Partial<Shape>[] {
    return onPeakSpans(tariff, start, end).map(([spanStart, spanEnd]) => ({
        type: "rect",
        xref: "x",
        yref,
        x0: formatForDisplay(spanStart, tariff.TimezoneStr),
        x1: formatForDisplay(spanEnd, tariff.TimezoneStr),
        y0: 0,
        y1: 1,
        fillcolor: ON_PEAK_FILL,
        layer: "below",
        line: { width: 0 },
    }));
}

/** For each step, whether its start is on-peak. */
export function onPeakStepMask(tariff: ResidentialTouTariff, stepStartS: number[]): boolean[] {
    return stepStartS.map((s) => periodAt(tariff, DateTime.fromSeconds(s)) === "OnPeak");
}

function atWallClock(day: DateTime, hhmm: string): DateTime {
    const [hour, minute] = hhmm.split(":").map(Number);
    return day.set({ hour, minute, second: 0, millisecond: 0 });
}
