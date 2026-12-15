import { z } from 'zod';
import { MonthDay } from '../formats';

/** Sema: https://schemas.electricity.works/types/tou.season/000 */
export const TouSeason = z.strictObject({
    Name: z.string(),
    Start: MonthDay,
    End: MonthDay,
    TypeName: z.literal('tou.season'),
    Version: z.literal('000'),
});
export type TouSeason = z.infer<typeof TouSeason>;
