import { z } from 'zod';
import { LeftRightDot, UtcMilliseconds, Uuid4Str } from '../../formats';
import { DataChannelGt } from '../DataChannelGt';
import { DerivedChannelGt } from '../DerivedChannelGt';
import { StateMachine } from '../StateMachine';
import { SpaceheatNodeGt303 } from './SpaceheatNodeGt303';
import { ResidentialTouTariff } from '../ResidentialTouTariff';
import { LAYOUT_AXIOMS } from '../layoutLiteAxioms';

/** Sema: https://schemas.electricity.works/types/layout.lite/015 */
export const LayoutLite015 = LAYOUT_AXIOMS.reduce(
    (schema, [check, message, path]) => schema.refine(check, { message, path: [path] }),
    z.strictObject({
        FromGNodeAlias: LeftRightDot,
        CreatedMs: UtcMilliseconds,
        MessageId: Uuid4Str,
        HardwareLayoutTypeName: LeftRightDot,
        ZoneList: z.array(z.string()),
        CriticalZoneList: z.array(z.string()),
        ShNodes: z.array(SpaceheatNodeGt303),
        DataChannels: z.array(DataChannelGt),
        DerivedChannels: z.array(DerivedChannelGt),
        StateMachines: z.array(StateMachine),
        Tariff: ResidentialTouTariff,
        TypeName: z.literal('layout.lite'),
        Version: z.literal('015'),
    }),
);
export type LayoutLite015 = z.infer<typeof LayoutLite015>;
