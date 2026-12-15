import { z } from 'zod';
import { DayOfWeek } from '../enums/DayOfWeek';
import { MonthDay, MonthNumber, MonthWeekdayOrdinal } from '../formats';

/** Sema: https://schemas.electricity.works/types/gregorian.holiday/000 */
export const GregorianHoliday = z
    .strictObject({
        Name: z.string(),
        MonthDay: MonthDay.optional(),
        Month: MonthNumber.optional(),
        Weekday: DayOfWeek.optional(),
        Ordinal: MonthWeekdayOrdinal.optional(),
        TypeName: z.literal('gregorian.holiday'),
        Version: z.literal('000'),
    })
    .refine(checkAxiom1, {
        message: 'Axiom 1 (OneRuleForm) failed: exactly one of MonthDay or the whole of Month, Weekday and Ordinal is present',
        path: ['MonthDay'],
    });
export type GregorianHoliday = z.infer<typeof GregorianHoliday>;

function checkAxiom1(h: { MonthDay?: string; Month?: number; Weekday?: string; Ordinal?: number }): boolean {
    const triple = [h.Month, h.Weekday, h.Ordinal].filter((v) => v !== undefined).length;
    if (triple !== 0 && triple !== 3) return false;
    return (h.MonthDay !== undefined) !== (triple === 3);
}
