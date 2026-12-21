import { DateTime } from 'luxon';
import { createContext } from 'react';
import { z } from 'zod';
import { AnyHouseSummary } from '../sema/types/AnyHouseSummary';

/** The summaries response parsed as `gw.house.summary` words. A summary
 *  that fails to parse is left out and warned about, so one house's seam
 *  fault does not blank the dashboard for the rest. */
export function parseHouseSummaries(data: unknown): AnyHouseSummary[] {
    const items = z.array(z.unknown()).parse(data);
    return items.flatMap((item) => {
        const parsed = AnyHouseSummary.safeParse(item);
        if (!parsed.success) {
            console.warn('gw.house.summary does not parse', item, parsed.error.issues);
            return [];
        }
        return [parsed.data];
    });
}

export function installationRoleForGNode(
    installationRoles: AnyHouseSummary[] | undefined,
    gNode: string | undefined,
): AnyHouseSummary | undefined {
    if (!installationRoles?.length || gNode == null || gNode === '') {
        return undefined;
    }
    const needle = decodeURIComponent(gNode).trim();
    return installationRoles.find((i) => i.GNodeAlias === needle);
}

export interface Session {
    username: string;
    isSystemAdmin: boolean;
    installations: AnyHouseSummary[];
}



export default createContext<Session | null>(null);

export function getRoleForInstallation(session: Session | null, installationGNode: string): string | null {
    if (!session) {
        return null;
    }

    return session.installations.find(ins => ins.GNodeAlias == installationGNode)?.Role || null;
}

/** Temporary: owners get the real-time page and this much of the
 *  visualizer. The backend enforces it (OWNER_LOOKBACK). */
export const OWNER_LOOKBACK_HOURS = 5;

export function isOwner(session: Session | null, installationGNode: string | undefined): boolean {
    return !!installationGNode && getRoleForInstallation(session, installationGNode) === 'Owner';
}

/** A login that only owns houses has no data export page. */
export function isOwnerOnly(session: Session | null): boolean {
    return !!session && !session.isSystemAdmin && session.installations.length > 0
        && session.installations.every(ins => ins.Role === 'Owner');
}

export function canViewRealTimePage(session: Session | null): boolean {
    return !!session && session.installations.some(ins => ['Owner', 'Admin'].includes(ins.Role));
}

export function canConnectRealTimeData(session: Session | null, installationGNode: string) : boolean {
    const role = getRoleForInstallation(session, installationGNode);
    return !!role && ['Owner', 'Admin'].includes(role);
}

export function hasUnlimitedLookback(session: Session, installationGNodes: string[]) {
    return !!session && installationGNodes.some(n => getRoleForInstallation(session, n) === 'Admin');
}

/** Only admins can view data newer than 10 days here. Owners have none:
 *  their one window is the visualizer's, `ownerEarliest`. */
export function canViewDataFromDate(session: Session | null, installationGNodes: string[], date: DateTime) {
    if (!session) {
        return false;
    }

    const roles = installationGNodes.map(n => getRoleForInstallation(session, n));
    if (roles.every(role => role === 'Admin')) {
        return true;
    }
    if (roles.includes('Owner')) {
        return false;
    }

    return date < DateTime.now().minus({days: 10});
}

/** The earliest time an owner may plot, to the minute. */
export function ownerEarliest(): DateTime {
    return DateTime.utc().minus({ hours: OWNER_LOOKBACK_HOURS }).startOf('minute');
}

/** Why the visualizer may not show this house up to `end`, or null when it may. */
export function visualizerRestriction(session: Session | null, installationGNode: string, end: DateTime): string | null {
    if (isOwner(session, installationGNode)) {
        return end > ownerEarliest()
            ? null
            : `Access restricted: you can only view the last ${OWNER_LOOKBACK_HOURS} hours for this house. Please choose a later end time and try again.`;
    }
    return canViewDataFromDate(session, [installationGNode], end)
        ? null
        : 'Access restricted: the end date must be more than 10 days in the past. Please choose an earlier end date and try again.';
}
