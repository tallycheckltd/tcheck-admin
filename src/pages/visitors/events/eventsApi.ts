/** Events & badges (2026-11-29) — what /visitor-events returns (server/src/services/events) and small helpers. */
import { api } from '../../../lib/api';
import type { BadgeSettings } from './badgeLayout';

export type Phase = 'UPCOMING' | 'OPEN' | 'BETWEEN_DAYS' | 'OVER' | 'CANCELLED';
export interface EventCounts { delegates: number; removed: number; printed: number; emailed: number; withEmail: number; onBarriers: number; arrived: number; insideNow: number }
export interface VisitorEvent {
  id: string; name: string; programmeName: string; datesText: string | null; datesLine: string; days: string[]; dayStart: string; dayEnd: string; hostName: string; accessGroupId: string | null;
  paper: 'A4' | 'LETTER'; designId: string | null; designName: string | null; replyToEmail: string | null; reminder: boolean; remindersSentAt: string | null; status: 'ACTIVE' | 'CANCELLED'; phase: Phase;
  startsAt: string | null; endsAt: string | null; nextDay: { day: string; start: string; end: string } | null; detailsDeletedAt: string | null; summary: { delegates: number; attended: number } | null; counts: EventCounts;
  reprintSuggested?: number;
}
export interface Barrier { on: boolean; online?: boolean; groups?: { id: string; name: string }[]; defaultGroupId?: string | null }
export interface EventDetail { event: VisitorEvent; barrier: Barrier; timezone: string | null; schoolName: string }
export interface EventOptions { barrier: Barrier; hostName: string; hostEmail: string | null; programmes: { id: string; name: string; startDate: string | null; endDate: string | null; members: number }[]; timezone: string | null; schoolName: string; sendsFrom: string }
export interface Delegate {
  id: string; name: string; email: string | null; phone: string | null; company: string | null; role: string | null; badgeNumber: number | null; code: string | null; removed: boolean; replaced: boolean;
  printedAt: string | null; printCount: number; emailedAt: string | null; email_: { state: 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED'; reason: string | null; at: string | null } | null;
  barrier: 'ON' | 'SENDING' | 'ERROR' | 'ENDED' | 'SUSPENDED' | null; barrierError: string | null; inside: boolean; lastInAt: string | null; arrivedToday: boolean; daysAttended: number;
}
export interface Design { id: string | null; name: string; settings: BadgeSettings; hasLogo: boolean; logoDataUrl: string | null; templateName: string | null; fields: string[]; uses: number }
export interface DesignList { standard: Design; designs: Design[] }
export interface Live {
  day: string; days: string[]; isToday: boolean; start: string; end: string; expected: number; arrived: number; insideNow: number; notYet: number;
  arrivals: { id: string; name: string; role: string | null; company: string | null; badgeNumber: number | null; at: string; how: string; gate: string | null; inside: boolean }[];
  missing: { id: string; name: string; role: string | null; company: string | null; badgeNumber: number | null; phone: string | null }[];
}
export interface Report {
  event: { id: string; name: string; programmeName: string; dates: string; days: string[] }; expected: number; attendedAny: number; started: boolean;
  noShows: { id: string; name: string; company: string | null; email: string | null; phone: string | null }[];
  perDay: { day: string; past: boolean; attended: number; rate: number; averageMinutes: number | null }[]; perHour: { hour: number; arrivals: number }[];
  people: { id: string; name: string; email: string | null; phone: string | null; company: string | null; role: string | null; badgeNumber: number | null; removed: boolean; daysAttended: number; days: { day: string; in: string | null; out: string | null; minutes: number | null }[] }[];
}

export const PHASE: Record<Phase, ['green' | 'blue' | 'amber' | 'gray' | 'red', string]> = { OPEN: ['green', 'On now'], BETWEEN_DAYS: ['amber', 'Between days'], UPCOMING: ['blue', 'Coming up'], OVER: ['gray', 'Over'], CANCELLED: ['red', 'Cancelled'] };

export const dayLabel = (d: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, opts);
export const badgeNo = (n: number | null) => String(n ?? 0).padStart(4, '0');
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
export const errText = (e: unknown, fallback = 'Something went wrong. Please try again.') => (e instanceof Error && e.message ? e.message : fallback);

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
export async function download(path: string) { const f = await api.getBlob(path); saveBlob(f.blob, f.filename); }

/** Today in the viewer's time, as YYYY-MM-DD. */
export function isoDay(d: Date): string { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export function daysBetween(from: string, to: string, max = 60): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T12:00:00`); const end = new Date(`${to}T12:00:00`);
  while (d <= end && out.length < max) { out.push(isoDay(d)); d.setDate(d.getDate() + 1); }
  return out;
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ordinal = (n: number) => (n % 100 >= 11 && n % 100 <= 13 ? `${n}th` : `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`);
/** The badge's date line (server/src/services/events/eventDays.ts datesLine). */
export function datesLine(days: string[]): string {
  const d = [...new Set(days)].sort();
  if (!d.length) return '';
  const p = (s: string) => ({ y: Number(s.slice(0, 4)), m: Number(s.slice(5, 7)) - 1, d: Number(s.slice(8)) });
  const a = p(d[0]!); const b = p(d[d.length - 1]!);
  const tail = `${MONTHS[b.m]} ${b.y}`;
  if (d.length === 1) return `${ordinal(a.d)} ${tail}`;
  if (a.y !== b.y) return `${ordinal(a.d)} ${MONTHS[a.m]} ${a.y} – ${ordinal(b.d)} ${tail}`;
  if (a.m !== b.m) return `${ordinal(a.d)} ${MONTHS[a.m]} – ${ordinal(b.d)} ${tail}`;
  return `${ordinal(a.d)} – ${ordinal(b.d)} ${tail}`;
}

/** Why an email failed, in words. */
export function emailProblem(reason: string | null): string {
  const r = (reason ?? '').toUpperCase();
  if (r.includes('BOUNCE')) return 'The address bounced';
  if (r.includes('COMPLAIN')) return 'They marked it as spam';
  if (r.includes('VALID')) return 'Not a valid address';
  if (r.includes('NOT_CONFIGURED')) return 'Email is not set up on this server';
  if (r.includes('UNSUB')) return 'They unsubscribed';
  return 'Not delivered';
}
