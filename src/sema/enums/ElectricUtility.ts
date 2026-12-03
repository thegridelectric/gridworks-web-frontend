import { z } from 'zod';
import { semaStrEnum } from './semaEnum';

/** Sema: https://schemas.electricity.works/enums/electric.utility/000 */
export const ElectricUtility = semaStrEnum('electric.utility', '000', ['Unknown', 'Versant'], 'Unknown');
export type ElectricUtility = z.infer<typeof ElectricUtility>;
