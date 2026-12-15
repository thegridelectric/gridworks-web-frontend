import { z } from 'zod';
import { semaStrEnum } from './semaEnum';

/** Sema: https://schemas.electricity.works/enums/tou.period/000 */
export const TouPeriod = semaStrEnum('tou.period', '000', ['Unknown', 'OffPeak', 'Shoulder', 'OnPeak'], 'Unknown');
export type TouPeriod = z.infer<typeof TouPeriod>;
