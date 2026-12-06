import type { User } from '../types';

/**
 * Products (2026-12-06) — a school has Tcheck, Visitors or both (School.features.tcheck / .visitors).
 * Tcheck is on unless switched off, so every school from before the switch keeps the whole dashboard.
 * With Tcheck off (a visitors-only organisation) the API refuses the Tcheck routes
 * (server/src/middleware/productGate.ts), so the dashboard shows only these pages.
 */
const VISITORS_ONLY_PATHS = /^\/(visitors|profile|legal|settings\/compliance|admin\/(users|school-admins|settings|audit|support|integrations|email-activity))(\/|$)/;

/** False only when the viewer's school has Tcheck switched off. Super Admin always has it. */
export function tcheckOn(user: User | null | undefined): boolean {
  if (!user || user.role === 'SUPER_ADMIN') return true;
  return user.school?.features?.tcheck !== false;
}

/** A page a visitors-only organisation can open. */
export function visitorsOnlyPath(path: string): boolean {
  return VISITORS_ONLY_PATHS.test(path);
}

/** Where a visitors-only organisation lands: admins on who is on site, everyone else on inviting. */
export function visitorsHomeFor(role: string | undefined): string {
  return role === 'SCHOOL_ADMIN' || role === 'ICT_ADMIN' ? '/visitors/on-site' : '/visitors/invite';
}
