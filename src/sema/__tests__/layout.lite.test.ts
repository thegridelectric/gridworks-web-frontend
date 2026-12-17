import { describe, expect, it } from 'vitest';
import beech011 from './fixtures/beech-layout.lite-011.json';
import elm013 from './fixtures/elm-layout.lite-013.json';
import tariff from './fixtures/registry-example-residential.tou.tariff-000.json';
import { AnyLayoutLite, hardwareLayoutTypeName, layoutTariff, legacyDeployment } from '../types/AnyLayoutLite';
import { DataChannelGt } from '../types/DataChannelGt';
import { DerivedChannelGt } from '../types/DerivedChannelGt';
import { LayoutLite } from '../types/LayoutLite';
import { LayoutLite013 } from '../types/old_versions/LayoutLite013';
import { LayoutLite014 } from '../types/old_versions/LayoutLite014';
import { LayoutLite015 } from '../types/old_versions/LayoutLite015';
import { SpaceheatNodeGt } from '../types/SpaceheatNodeGt';
import { SpaceheatNodeGt303 } from '../types/old_versions/SpaceheatNodeGt303';

function firstIssue(result: { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } }) {
    const issue = result.error.issues[0];
    return { path: issue.path.join('.'), message: issue.message };
}

/** The registry's layout.lite 014 example Tariff, on elm's 013 layout. */
const elm014 = {
    ...elm013,
    Tariff: {
        Alias: 'versant.a1.home.eco.bonus',
        DisplayName: 'Home Eco Rate with Bonus Meter',
        TimezoneStr: 'America/New_York',
        OnPeakWindows: [
            { Start: '07:00', End: '12:00', Days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], TypeName: 'gw.tou.window', Version: '000' },
            { Start: '16:00', End: '20:00', Days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], TypeName: 'gw.tou.window', Version: '000' },
        ],
        TypeName: 'gw.tou.tariff',
        Version: '000',
    },
    Version: '014',
};

describe('layout.lite 014', () => {
    it('parses elm with the registry example tariff and round-trips it', () => {
        const parsed = LayoutLite014.parse(elm014);
        expect(parsed.Tariff.OnPeakWindows.length).toBe(2);
        expect(LayoutLite014.parse(JSON.parse(JSON.stringify(parsed)))).toEqual(elm014);
    });

    it('requires the tariff', () => {
        expect(LayoutLite014.safeParse({ ...elm013, Version: '014' }).success).toBe(false);
    });

    it('resolves through AnyLayoutLite as the 014 word', () => {
        expect(AnyLayoutLite.parse(elm014).Version).toBe('014');
    });

    it('fails axiom 3 when a critical zone is not a zone', () => {
        const result = LayoutLite014.safeParse({ ...elm014, CriticalZoneList: ['attic'] });
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(firstIssue(result).message).toMatch(/^Axiom 3 \(CriticalZoneSubset\) failed/);
        }
    });
});

/** The registry's layout.lite 015 example Tariff, on elm's 013 layout. */
const elm015 = { ...elm013, Tariff: tariff, Version: '015' };

describe('layout.lite 015', () => {
    it('parses elm with the registry example tariff and round-trips it', () => {
        const parsed = LayoutLite015.parse(elm015);
        expect(parsed.Tariff.Periods.length).toBe(3);
        expect(parsed.Tariff.Holidays.length).toBe(10);
        expect(LayoutLite015.parse(JSON.parse(JSON.stringify(parsed)))).toEqual(elm015);
    });

    it('requires the residential tariff, not the windows-only one', () => {
        expect(LayoutLite015.safeParse({ ...elm013, Version: '015' }).success).toBe(false);
        expect(LayoutLite015.safeParse({ ...elm014, Version: '015' }).success).toBe(false);
    });

    it('resolves through AnyLayoutLite as the 015 word', () => {
        expect(AnyLayoutLite.parse(elm015).Version).toBe('015');
    });

    it('fails axiom 3 when a critical zone is not a zone', () => {
        const result = LayoutLite015.safeParse({ ...elm015, CriticalZoneList: ['attic'] });
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(firstIssue(result).message).toMatch(/^Axiom 3 \(CriticalZoneSubset\) failed/);
        }
    });
});

/** Elm's 015 layout with every node at spaceheat.node.gt 304, the one change 016 makes. */
const elm016 = { ...elm015, ShNodes: elm013.ShNodes.map((n) => ({ ...n, Version: '304' })), Version: '016' };

describe('layout.lite 016', () => {
    it('parses elm on 304 nodes and round-trips it', () => {
        const parsed = LayoutLite.parse(elm016);
        expect(parsed.ShNodes.every((n) => n.Version === '304')).toBe(true);
        expect(LayoutLite.parse(JSON.parse(JSON.stringify(parsed)))).toEqual(elm016);
    });

    it('requires 304 nodes, and 015 requires 303', () => {
        expect(LayoutLite.safeParse({ ...elm015, Version: '016' }).success).toBe(false);
        expect(LayoutLite015.safeParse({ ...elm016, Version: '015' }).success).toBe(false);
    });

    it('resolves through AnyLayoutLite as the 016 word', () => {
        expect(AnyLayoutLite.parse(elm016).Version).toBe('016');
    });

    it('fails axiom 3 when a critical zone is not a zone', () => {
        const result = LayoutLite.safeParse({ ...elm016, CriticalZoneList: ['attic'] });
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(firstIssue(result).message).toMatch(/^Axiom 3 \(CriticalZoneSubset\) failed/);
        }
    });
});

describe('the facts a page reads off any layout', () => {
    it('states the legacy deployment fields for 011 and 012 only', () => {
        expect(legacyDeployment(AnyLayoutLite.parse(beech011))?.TotalStoreTanks).toBe(beech011.TotalStoreTanks);
        expect(legacyDeployment(AnyLayoutLite.parse(elm013))).toBeUndefined();
        expect(legacyDeployment(AnyLayoutLite.parse(elm016))).toBeUndefined();
    });

    it('states the hardware layout word from 013 on', () => {
        expect(hardwareLayoutTypeName(AnyLayoutLite.parse(beech011))).toBeUndefined();
        expect(hardwareLayoutTypeName(AnyLayoutLite.parse(elm013))).toBe(elm013.HardwareLayoutTypeName);
        expect(hardwareLayoutTypeName(AnyLayoutLite.parse(elm016))).toBe(elm013.HardwareLayoutTypeName);
    });

    it('states the residential tariff from 015 on', () => {
        expect(layoutTariff(AnyLayoutLite.parse(elm014))).toBeUndefined();
        expect(layoutTariff(AnyLayoutLite.parse(elm015))?.Periods.length).toBe(3);
        expect(layoutTariff(AnyLayoutLite.parse(elm016))?.Periods.length).toBe(3);
    });
});

describe('layout.lite 013', () => {
    it('parses elm, pulled from gridworks.layouts 2026-10-28', () => {
        const parsed = LayoutLite013.parse(elm013);
        expect(parsed.DataChannels.length).toBe(elm013.DataChannels.length);
        expect(parsed.DerivedChannels.length).toBe(elm013.DerivedChannels.length);
        expect(parsed.StateMachines.length).toBe(elm013.StateMachines.length);
    });

    it('round-trips elm unchanged', () => {
        const once = LayoutLite013.parse(elm013);
        expect(LayoutLite013.parse(JSON.parse(JSON.stringify(once)))).toEqual(elm013);
    });

    it('resolves through AnyLayoutLite as the 013 word', () => {
        const parsed = AnyLayoutLite.parse(elm013);
        expect(parsed.Version).toBe('013');
    });

    it('fails axiom 1 when a data channel is captured by a node with no actor', () => {
        const nodes = elm013.ShNodes.map((n) =>
            n.Name === elm013.DataChannels[0].CapturedByNodeName ? { ...n, ActorClass: 'NoActor', ActorHierarchyName: undefined } : n,
        );
        const result = LayoutLite013.safeParse({ ...elm013, ShNodes: nodes });
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(firstIssue(result).message).toMatch(/^Axiom 1 \(DcNodeConsistency\) failed/);
        }
    });

    it('fails axiom 3 when a critical zone is not a zone', () => {
        const result = LayoutLite013.safeParse({ ...elm013, CriticalZoneList: ['attic'] });
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(firstIssue(result)).toEqual({
                path: 'CriticalZoneList',
                message: expect.stringMatching(/^Axiom 3 \(CriticalZoneSubset\) failed/),
            });
        }
    });

    it('fails axiom 5 when two state machines share a node', () => {
        const machines = [...elm013.StateMachines, elm013.StateMachines[0]];
        const result = LayoutLite013.safeParse({ ...elm013, StateMachines: machines });
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(firstIssue(result).message).toMatch(/^Axiom 5 \(StateMachineNodeConsistency\) failed/);
        }
    });
});

describe('data.channel.gt 004', () => {
    const hpEwt = elm013.DataChannels.find((c) => c.Name === 'hp-ewt')!;

    it('declares hp-ewt in CelsiusTimes100', () => {
        expect(DataChannelGt.parse(hpEwt).TelemetryName).toBe('CelsiusTimes100');
    });

    it('fails axiom 1 when Quantity disagrees with TelemetryName', () => {
        const result = DataChannelGt.safeParse({ ...hpEwt, Quantity: 'Power' });
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(firstIssue(result)).toEqual({
                path: 'Quantity',
                message: expect.stringMatching(/^Axiom 1 \(TelemetryQuantityConsistency\) failed/),
            });
        }
    });
});

describe('derived.channel.gt 003', () => {
    const tank1 = elm013.DerivedChannels.find((c) => c.Name === 'tank1-depth1')!;

    it('declares tank1-depth1 in FahrenheitX100', () => {
        expect(DerivedChannelGt.parse(tank1).OutputUnit).toBe('FahrenheitX100');
    });

    it('fails axiom 1 when an OnTrigger channel declares a period', () => {
        const result = DerivedChannelGt.safeParse({ ...tank1, EmissionMethod: 'OnTrigger', EmitPeriodS: 60 });
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(firstIssue(result).message).toMatch(/^Axiom 1 \(EmissionSemanticsConsistency\) failed/);
        }
    });

    it('fails axiom 2 when OutputQuantity disagrees with OutputUnit', () => {
        const result = DerivedChannelGt.safeParse({ ...tank1, OutputQuantity: 'Power' });
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(firstIssue(result).message).toMatch(/^Axiom 2 \(OutputUnitQuantityConsistency\) failed/);
        }
    });
});

describe('spaceheat.node.gt 304', () => {
    const relay = { ...elm013.ShNodes.find((n) => n.Handle !== undefined && n.Handle.includes('.'))!, Version: '304' };
    const ctReader = { ...relay, Handle: undefined, ActorHierarchyName: 's.ct-reader', Name: 'ct-reader', ActorClass: 'I2cCtReader' };

    it('fails axiom 2 when the handle does not end with the name', () => {
        const result = SpaceheatNodeGt.safeParse({ ...relay, Handle: `${relay.Handle}.other` });
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(firstIssue(result).path).toBe('Handle');
        }
    });

    it('keeps a field the word does not declare, as additionalProperties allows', () => {
        const parsed = SpaceheatNodeGt.parse({ ...relay, Extra: 'kept' });
        expect((parsed as Record<string, unknown>).Extra).toBe('kept');
    });

    it('names the CT reader, which 303 does not know: its enum falls to NoActor and axiom 1 refuses the hierarchy name', () => {
        expect(SpaceheatNodeGt.parse(ctReader).ActorClass).toBe('I2cCtReader');
        const result = SpaceheatNodeGt303.safeParse({ ...ctReader, Version: '303' });
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(firstIssue(result).message).toMatch(/^Axiom 1 \(ActorHierarchyConstraints\) failed/);
        }
    });
});

describe('layout.lite 011 reader', () => {
    it('reads beech, pulled from gridworks.layouts 2026-10-28, through AnyLayoutLite', () => {
        const parsed = AnyLayoutLite.parse(beech011);
        expect(parsed.Version).toBe('011');
        expect(parsed.DataChannels.length).toBe(beech011.DataChannels.length);
    });

    it('declares beech temperatures in WaterTempCTimes1000', () => {
        const parsed = AnyLayoutLite.parse(beech011);
        const hpEwt = parsed.DataChannels.find((c) => c.Name === 'hp-ewt');
        expect(hpEwt?.TelemetryName).toBe('WaterTempCTimes1000');
    });

    it('decodes a 011 data channel with a telemetry name the 006 enum lacks to Unknown', () => {
        const channels = [{ ...beech011.DataChannels[0], TelemetryName: 'BinaryState' }];
        const parsed = AnyLayoutLite.parse({ ...beech011, DataChannels: channels });
        expect(parsed.DataChannels[0].TelemetryName).toBe('Unknown');
    });
});
