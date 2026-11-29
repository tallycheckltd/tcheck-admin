import { daysBetween, isoDay, type EventOptions, type VisitorEvent } from './eventsApi';

/** The event form's fields, and to and from what the API takes. */
export interface EventDraft { name: string; programmeName: string; datesText: string; first: string; last: string; skip: string[]; dayStart: string; dayEnd: string; hostName: string; accessGroupId: string; paper: 'A4' | 'LETTER'; designId: string; replyToEmail: string; reminder: boolean }

export function draftFrom(e: VisitorEvent): EventDraft {
  const all = daysBetween(e.days[0]!, e.days[e.days.length - 1]!);
  return { name: e.name, programmeName: e.programmeName, datesText: e.datesText ?? '', first: e.days[0]!, last: e.days[e.days.length - 1]!, skip: all.filter((d) => !e.days.includes(d)), dayStart: e.dayStart, dayEnd: e.dayEnd, hostName: e.hostName, accessGroupId: e.accessGroupId ?? '', paper: e.paper, designId: e.designId ?? '', replyToEmail: e.replyToEmail ?? '', reminder: e.reminder };
}
export function newDraft(o: EventOptions): EventDraft {
  const t = isoDay(new Date(Date.now() + 86_400_000));
  return { name: '', programmeName: '', datesText: '', first: t, last: t, skip: [], dayStart: '07:30', dayEnd: '18:00', hostName: o.hostName, accessGroupId: '', paper: 'A4', designId: '', replyToEmail: o.hostEmail ?? '', reminder: true };
}
export function bodyOf(d: EventDraft) {
  return { name: d.name.trim(), programmeName: (d.programmeName.trim() || d.name.trim()), datesText: d.datesText.trim() || null, days: daysBetween(d.first, d.last).filter((x) => !d.skip.includes(x)), dayStart: d.dayStart, dayEnd: d.dayEnd, hostName: d.hostName.trim() || null, accessGroupId: d.accessGroupId || null, paper: d.paper, designId: d.designId || null, replyToEmail: d.replyToEmail.trim() || null, reminder: d.reminder };
}

