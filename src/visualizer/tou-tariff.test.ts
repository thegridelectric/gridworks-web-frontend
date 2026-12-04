import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import elm013 from "../sema/__tests__/fixtures/elm-layout.lite-013.json";
import versant from "../sema/__tests__/fixtures/registry-example-residential.tou.tariff-000.json";
import { AnyHouseSummary } from "../sema/types/AnyHouseSummary";
import {
    deliveryPremiumUsdMwh,
    flatDeliveryPrices,
    isHoliday,
    layoutTariff,
    onPeakShapes,
    onPeakSpans,
    onPeakStepMask,
    periodAt,
    ResidentialTouTariff,
    seasonAt,
} from "./tou-tariff";

/** The registry's Versant A-1 instance: on-peak weekdays 07:00-12:00 and
 *  16:00-20:00, shoulder weekdays 12:00-16:00 and weekends 07:00-20:00,
 *  ten holidays read as Sunday, no observance shift. */
const tariff: ResidentialTouTariff = ResidentialTouTariff.parse(versant);

const et = (iso: string) => DateTime.fromISO(iso, { zone: "America/New_York" });
const asIso = (spans: [DateTime, DateTime][]) => spans.map(([a, b]) => [a.toISO(), b.toISO()]);

const WINTER_ON_PEAK_PREMIUM = 588.532 - 58.556;
const NON_WINTER_ON_PEAK_PREMIUM = 574.178 - 58.556;
const SHOULDER_PREMIUM = 64.429 - 58.556;

describe("periodAt", () => {
    it("reads a weekday's rungs off the wall clock", () => {
        // Wednesday 2026-11-18
        expect(periodAt(tariff, et("2026-11-18T06:59"))).toBe("OffPeak");
        expect(periodAt(tariff, et("2026-11-18T07:00"))).toBe("OnPeak");
        expect(periodAt(tariff, et("2026-11-18T11:59"))).toBe("OnPeak");
        expect(periodAt(tariff, et("2026-11-18T12:00"))).toBe("Shoulder");
        expect(periodAt(tariff, et("2026-11-18T16:00"))).toBe("OnPeak");
        expect(periodAt(tariff, et("2026-11-18T20:00"))).toBe("OffPeak");
    });

    it("reads a weekend as shoulder in the day and off-peak at night", () => {
        // Saturday 2026-11-14
        expect(periodAt(tariff, et("2026-11-14T07:00"))).toBe("Shoulder");
        expect(periodAt(tariff, et("2026-11-14T19:59"))).toBe("Shoulder");
        expect(periodAt(tariff, et("2026-11-14T20:00"))).toBe("OffPeak");
    });

    it("reads Thanksgiving 2026 as the Sunday the tariff names", () => {
        const thanksgiving = et("2026-11-26T08:00");
        expect(thanksgiving.weekdayLong).toBe("Thursday");
        expect(isHoliday(tariff, thanksgiving)).toBe(true);
        expect(periodAt(tariff, thanksgiving)).toBe("Shoulder");
        expect(periodAt(tariff, et("2026-11-26T22:00"))).toBe("OffPeak");
        expect(isHoliday(tariff, et("2026-11-19T08:00"))).toBe(false);
    });

    it("resolves a fixed-date holiday in the year it is asked for", () => {
        expect(isHoliday(tariff, et("2026-07-04T10:00"))).toBe(true);
        expect(isHoliday(tariff, et("2027-01-01T10:00"))).toBe(true);
    });

    it("reads ordinal 5 as the month's last occurrence", () => {
        // Memorial Day: the last Monday of May. May 2026 has four Mondays, May 2027 five.
        expect(isHoliday(tariff, et("2026-05-25T10:00"))).toBe(true);
        expect(isHoliday(tariff, et("2026-06-01T10:00"))).toBe(false);
        expect(isHoliday(tariff, et("2027-05-31T10:00"))).toBe(true);
        expect(isHoliday(tariff, et("2027-05-24T10:00"))).toBe(false);
    });

    it("reads the wall clock in the tariff's zone whatever zone the instant is in", () => {
        expect(periodAt(tariff, DateTime.fromISO("2026-11-18T12:00Z"))).toBe("OnPeak"); // 07:00 ET
    });
});

describe("seasonAt", () => {
    it("wraps winter over the year end", () => {
        expect(seasonAt(tariff, et("2026-11-01T00:00"))).toBe("Winter");
        expect(seasonAt(tariff, et("2027-02-15T00:00"))).toBe("Winter");
        expect(seasonAt(tariff, et("2027-03-01T00:00"))).toBe("Non-Winter");
        expect(seasonAt(tariff, et("2026-10-31T23:00"))).toBe("Non-Winter");
    });
});

describe("deliveryPremiumUsdMwh", () => {
    it("is the period's price over the season's off-peak price", () => {
        expect(deliveryPremiumUsdMwh(tariff, et("2026-11-18T07:00"))).toBeCloseTo(WINTER_ON_PEAK_PREMIUM);
        expect(deliveryPremiumUsdMwh(tariff, et("2026-06-17T07:00"))).toBeCloseTo(NON_WINTER_ON_PEAK_PREMIUM);
        expect(deliveryPremiumUsdMwh(tariff, et("2026-11-18T14:00"))).toBeCloseTo(SHOULDER_PREMIUM);
        expect(deliveryPremiumUsdMwh(tariff, et("2026-11-18T21:00"))).toBe(0);
    });

    it("is the shoulder premium, not the on-peak one, at 08:00 on Thanksgiving", () => {
        expect(deliveryPremiumUsdMwh(tariff, et("2026-11-26T08:00"))).toBeCloseTo(SHOULDER_PREMIUM);
    });
});

describe("flatDeliveryPrices", () => {
    // Wednesday 2026-11-18: 07:00 and 17:00 ET are on-peak, 14:00 is shoulder, 21:00 off-peak.
    const steps = [et("2026-11-18T07:00"), et("2026-11-18T14:00"), et("2026-11-18T17:00"), et("2026-11-18T21:00")]
        .map((t) => t.toSeconds());

    it("takes each step's premium off and leaves off-peak alone", () => {
        const flat = flatDeliveryPrices(tariff, steps, [643.442, 100, 647.132, 91.066]);
        expect(flat[0]).toBeCloseTo(643.442 - WINTER_ON_PEAK_PREMIUM);
        expect(flat[1]).toBeCloseTo(100 - SHOULDER_PREMIUM);
        expect(flat[2]).toBeCloseTo(647.132 - WINTER_ON_PEAK_PREMIUM);
        expect(flat[3]).toBe(91.066);
    });

    it("stays positive at 08:00 on Thanksgiving, priced at shoulder delivery", () => {
        const price = 64.429 + 40;
        const flat = flatDeliveryPrices(tariff, [et("2026-11-26T08:00").toSeconds()], [price]);
        expect(flat[0]).toBeCloseTo(58.556 + 40);
    });
});

describe("onPeakSpans", () => {
    it("lays both weekday windows over a weekday", () => {
        // Wednesday 2026-11-18; 11-11, Veterans Day, is read as Sunday and has none
        const spans = onPeakSpans(tariff, et("2026-11-18T00:00"), et("2026-11-19T00:00"));
        expect(asIso(spans)).toEqual([
            [et("2026-11-18T07:00").toISO(), et("2026-11-18T12:00").toISO()],
            [et("2026-11-18T16:00").toISO(), et("2026-11-18T20:00").toISO()],
        ]);
    });

    it("has no spans on a weekend, on Veterans Day or on Thanksgiving", () => {
        expect(onPeakSpans(tariff, et("2026-11-14T00:00"), et("2026-11-16T00:00"))).toEqual([]);
        expect(onPeakSpans(tariff, et("2026-11-11T00:00"), et("2026-11-12T00:00"))).toEqual([]);
        expect(onPeakSpans(tariff, et("2026-11-26T00:00"), et("2026-11-27T00:00"))).toEqual([]);
    });

    it("clips a span to the range", () => {
        const spans = onPeakSpans(tariff, et("2026-11-18T10:30"), et("2026-11-18T17:15"));
        expect(asIso(spans)).toEqual([
            [et("2026-11-18T10:30").toISO(), et("2026-11-18T12:00").toISO()],
            [et("2026-11-18T16:00").toISO(), et("2026-11-18T17:15").toISO()],
        ]);
    });

    it("reads the windows in the tariff's zone whatever zone the range is in", () => {
        const start = DateTime.fromISO("2026-11-18T12:00Z"); // 07:00 ET
        const end = DateTime.fromISO("2026-11-18T17:00Z"); // 12:00 ET
        const spans = onPeakSpans(tariff, start, end);
        expect(spans).toHaveLength(1);
        expect(spans[0][0].toMillis()).toBe(start.toMillis());
        expect(spans[0][1].toMillis()).toBe(end.toMillis());
    });
});

/** The registry's gw.house.summary 004 example, with a layout. */
const summaryWith = (layout: object, version = "004") => AnyHouseSummary.parse({
    Role: "Viewer",
    TaGNodeId: "5d3e8f14-7a2b-4c6e-9f10-2b8d4e6a1c3f",
    GNodeAlias: "hw1.isone.me.versant.keene.elm",
    Layout: layout,
    SendTimeMs: 1792014000000,
    TypeName: "gw.house.summary",
    Version: version,
});

describe("layoutTariff", () => {
    it("is the layout's Tariff when the layout is 015", () => {
        const summary = summaryWith({ ...elm013, Tariff: versant, Version: "015" });
        expect(layoutTariff(summary)).toEqual(tariff);
    });

    it("is null for a 013 layout, a summary with no layout, and no summary", () => {
        expect(layoutTariff(summaryWith(elm013))).toBeNull();
        expect(layoutTariff(summaryWith(undefined as unknown as object))).toBeNull();
        expect(layoutTariff(undefined)).toBeNull();
    });
});

describe("onPeakShapes", () => {
    it("lays one full-height rectangle per span on the first time axis, in the tariff's zone", () => {
        const shapes = onPeakShapes(tariff, et("2026-11-18T00:00"), et("2026-11-19T00:00"));
        expect(shapes.map((s) => [s.x0, s.x1])).toEqual([
            ["2026-11-18T07:00:00", "2026-11-18T12:00:00"],
            ["2026-11-18T16:00:00", "2026-11-18T20:00:00"],
        ]);
        expect(shapes.every((s) => s.xref === "x" && s.yref === "paper" && s.y0 === 0 && s.y1 === 1)).toBe(true);
    });
});

describe("onPeakStepMask", () => {
    it("marks the on-peak step starts and none on Thanksgiving", () => {
        const steps = [et("2026-11-18T06:00"), et("2026-11-18T07:00"), et("2026-11-18T11:59"), et("2026-11-18T12:00"), et("2026-11-26T08:00")]
            .map((t) => t.toSeconds());
        expect(onPeakStepMask(tariff, steps)).toEqual([false, true, true, false, false]);
    });
});
