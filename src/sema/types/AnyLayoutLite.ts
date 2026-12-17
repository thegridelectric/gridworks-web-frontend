import { z } from 'zod';
import type { SeasonalStorageMode } from '../enums/SeasonalStorageMode';
import { LayoutLite } from './LayoutLite';
import { LayoutLite013 } from './old_versions/LayoutLite013';
import { LayoutLite014 } from './old_versions/LayoutLite014';
import { LayoutLite015 } from './old_versions/LayoutLite015';
import { LayoutLite011Reader, LayoutLite012Reader } from './old_versions/LayoutLiteReaders';
import type { ResidentialTouTariff } from './ResidentialTouTariff';

/** The `layout.lite` versions the browser reads: 016, 015, 014 and 013 as
 *  whole words, 011 and 012 through their readers. */
export const AnyLayoutLite = z.union([LayoutLite, LayoutLite015, LayoutLite014, LayoutLite013, LayoutLite012Reader, LayoutLite011Reader]);
export type AnyLayoutLite = z.infer<typeof AnyLayoutLite>;

/** The facts a page reads off a layout whatever its version. A page calls
 *  these and never branches on `Version` itself, so a new layout version is
 *  an edit here and nowhere else. */

/** The deployment fields 013 retired: present on 011 and 012 only. */
export function legacyDeployment(l: AnyLayoutLite): { Strategy: string; SeasonalStorageMode: SeasonalStorageMode; TotalStoreTanks: number } | undefined {
    return l.Version === '011' || l.Version === '012' ? l : undefined;
}

/** The hardware layout word the scada built from, which 013 on state. */
export function hardwareLayoutTypeName(l: AnyLayoutLite): string | undefined {
    return l.Version === '011' || l.Version === '012' ? undefined : l.HardwareLayoutTypeName;
}

/** The residential tariff the layout states, which 015 on carry as `Tariff`. */
export function layoutTariff(l: AnyLayoutLite): ResidentialTouTariff | undefined {
    return l.Version === '015' || l.Version === '016' ? l.Tariff : undefined;
}
