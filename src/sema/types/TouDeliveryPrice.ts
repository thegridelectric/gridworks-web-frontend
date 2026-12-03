import { z } from 'zod';
import { TouPeriod } from '../enums/TouPeriod';
import { PositiveFloat } from '../formats';

/** Sema: https://schemas.electricity.works/types/tou.delivery.price/000 */
export const TouDeliveryPrice = z.strictObject({
    Season: z.string(),
    Period: TouPeriod,
    UsdPerMwh: PositiveFloat,
    TypeName: z.literal('tou.delivery.price'),
    Version: z.literal('000'),
});
export type TouDeliveryPrice = z.infer<typeof TouDeliveryPrice>;
