import { z } from 'zod';
import { TouPeriod } from '../enums/TouPeriod';
import { TouWindow } from './TouWindow';

/** Sema: https://schemas.electricity.works/types/tou.period.schedule/000 */
export const TouPeriodSchedule = z.strictObject({
    Period: TouPeriod,
    UtilityLabel: z.string(),
    Windows: z.array(TouWindow),
    TypeName: z.literal('tou.period.schedule'),
    Version: z.literal('000'),
});
export type TouPeriodSchedule = z.infer<typeof TouPeriodSchedule>;
