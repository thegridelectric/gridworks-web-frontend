import { z } from 'zod';
import { semaStrEnum } from './semaEnum';

/** Sema: https://schemas.electricity.works/enums/holiday.observance/000 */
export const HolidayObservance = semaStrEnum(
    'holiday.observance',
    '000',
    ['Unknown', 'NoShift', 'SundayToMonday', 'SaturdayToFridaySundayToMonday'],
    'Unknown',
);
export type HolidayObservance = z.infer<typeof HolidayObservance>;
