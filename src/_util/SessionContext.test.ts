import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import type { AnyHouseSummary } from '../sema/types/AnyHouseSummary';
import { canViewDataFromDate, canViewRealTimePage, isOwnerOnly, visualizerRestriction, type Session } from './SessionContext';

const BEECH = 'hw1.beech';
const OAK = 'hw1.oak';
type Role = AnyHouseSummary['Role'];

function sessionOf(beech: Role, oak: Role): Session {
    const house = (GNodeAlias: string, role: Role) => ({ GNodeAlias, Role: role }) as AnyHouseSummary;
    return { username: 'u', isSystemAdmin: false, installations: [house(BEECH, beech), house(OAK, oak)] };
}

const ago = (hours: number) => DateTime.utc().minus({ hours });

describe('owner access', () => {
    it('hides data export only when every house is owned', () => {
        expect(isOwnerOnly(sessionOf('Owner', 'Owner'))).toBe(true);
        expect(isOwnerOnly(sessionOf('Owner', 'Viewer'))).toBe(false);
        expect(isOwnerOnly({ ...sessionOf('Owner', 'Owner'), installations: [] })).toBe(false);
        expect(canViewRealTimePage(sessionOf('Owner', 'Viewer'))).toBe(true);
    });

    it('shows an owner the last 5 hours and nothing older', () => {
        const session = sessionOf('Owner', 'Owner');
        expect(visualizerRestriction(session, BEECH, ago(0))).toBeNull();
        expect(visualizerRestriction(session, BEECH, ago(4.9))).toBeNull();
        expect(visualizerRestriction(session, BEECH, ago(5.1))).toMatch(/last 5 hours/);
        expect(visualizerRestriction(session, BEECH, ago(24 * 20))).toMatch(/last 5 hours/);
        expect(canViewDataFromDate(session, [BEECH], ago(24 * 20))).toBe(false);
    });

    it('leaves a viewer and a house admin as they were', () => {
        const session = sessionOf('Viewer', 'Admin');
        expect(visualizerRestriction(session, BEECH, ago(24 * 20))).toBeNull();
        expect(visualizerRestriction(session, BEECH, ago(1))).toMatch(/10 days/);
        expect(visualizerRestriction(session, OAK, ago(1))).toBeNull();
        expect(canViewDataFromDate(session, [OAK], ago(1))).toBe(true);
    });
});
