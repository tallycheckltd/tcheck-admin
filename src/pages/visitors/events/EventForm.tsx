import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useApi } from '../../../hooks/useApi';
import { type EventDraft } from './eventDraft';
import { BadgePreview } from './BadgePreview';
import { dayLabel, datesLine, daysBetween, errText, type DesignList, type EventOptions } from './eventsApi';

const isWeekend = (d: string) => [0, 6].includes(new Date(`${d}T12:00:00`).getDay());

/** Step 1: the event itself, with the badge beside it as they type. Also the event's Settings tab. */
export function EventForm({ draft, setDraft, options, submitLabel, onSubmit, locked }: {
  draft: EventDraft; setDraft: (d: EventDraft) => void; options: EventOptions; submitLabel: string; onSubmit: () => Promise<void>; locked?: string | null;
}) {
  const designs = useApi<DesignList>('/visitor-events/designs');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof EventDraft>(k: K, v: EventDraft[K]) => setDraft({ ...draft, [k]: v });
  const all = useMemo(() => daysBetween(draft.first, draft.last), [draft.first, draft.last]);
  const days = all.filter((d) => !draft.skip.includes(d));
  const design = designs.data ? (designs.data.designs.find((d) => d.id === draft.designId) ?? designs.data.standard) : null;
  const logo = design ? design.logoDataUrl ?? designs.data!.standard.logoDataUrl : null;

  const problem = draft.name.trim().length < 2 ? 'Give the event a name' : !draft.first || !draft.last ? 'Pick the first and last day' : draft.last < draft.first ? 'The last day is before the first day' : !days.length ? 'Pick at least one day' : draft.dayEnd <= draft.dayStart ? 'The day must end after it starts' : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) { setError(problem); return; }
    setBusy(true); setError(null);
    try { await onSubmit(); } catch (x) { setError(errText(x)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
      <fieldset disabled={!!locked || busy} className="glass-card space-y-5 p-5 disabled:opacity-70">
        {locked && <p className="rounded-xl bg-slate-100 px-4 py-2.5 text-sm text-slate-700 dark:bg-white/10 dark:text-slate-300">{locked}</p>}
        <Input label="Event name" value={draft.name} maxLength={120} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Leadership Summit 2026" required />
        <Input label="Programme name on the badge" value={draft.programmeName} maxLength={120} onChange={(e) => set('programmeName', e.target.value)} placeholder={draft.name || 'e.g. PhD - HCM'} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First day" type="date" value={draft.first} onChange={(e) => setDraft({ ...draft, first: e.target.value, last: draft.last < e.target.value ? e.target.value : draft.last, skip: [] })} required />
          <Input label="Last day" type="date" value={draft.last} min={draft.first} onChange={(e) => setDraft({ ...draft, last: e.target.value, skip: [] })} required />
          <Input label="Doors open" type="time" value={draft.dayStart} onChange={(e) => set('dayStart', e.target.value)} required />
          <Input label="Doors close" type="time" value={draft.dayEnd} onChange={(e) => set('dayEnd', e.target.value)} required />
        </div>
        {all.length > 1 && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Event days <span className="font-normal text-slate-500">({days.length})</span></p>
              {all.some(isWeekend) && <button type="button" className="text-xs font-semibold text-[#004aad] hover:underline dark:text-blue-300" onClick={() => set('skip', all.filter(isWeekend).every((d) => draft.skip.includes(d)) ? draft.skip.filter((d) => !isWeekend(d)) : [...new Set([...draft.skip, ...all.filter(isWeekend)])])}>{all.filter(isWeekend).every((d) => draft.skip.includes(d)) ? 'Include weekends' : 'Skip weekends'}</button>}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {all.map((d) => { const on = !draft.skip.includes(d); return (
                <button key={d} type="button" aria-pressed={on} onClick={() => set('skip', on ? [...draft.skip, d] : draft.skip.filter((x) => x !== d))}
                  className={`rounded-full px-3 py-1 text-xs font-medium ring-1 transition-colors ${on ? 'bg-blue-50 text-[#004aad] ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-200' : 'bg-white text-slate-400 line-through ring-slate-200 dark:bg-transparent dark:ring-white/10'}`}>{dayLabel(d)}</button>); })}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">Tap a day to leave it out. Badges don't open the barriers on days left out.</p>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Date line on the badge" value={draft.datesText} maxLength={60} onChange={(e) => set('datesText', e.target.value)} placeholder={datesLine(days)} />
          <Input label="Host shown on passes" value={draft.hostName} maxLength={120} onChange={(e) => set('hostName', e.target.value)} />
          <Input label="Replies to delegates' emails go to" type="email" value={draft.replyToEmail} onChange={(e) => set('replyToEmail', e.target.value)} placeholder="events@…" />
          <label className="space-y-1 text-sm font-medium text-gray-700 dark:text-gray-300">Paper
            <select value={draft.paper} onChange={(e) => set('paper', e.target.value as 'A4' | 'LETTER')} className="w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-normal text-gray-900 dark:border-white/10 dark:bg-white/5 dark:text-white">
              <option value="A4">A4 (5 badges a sheet)</option><option value="LETTER">Letter (4 badges a sheet)</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-gray-700 dark:text-gray-300">Badge design
            <select value={draft.designId} onChange={(e) => set('designId', e.target.value)} className="w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-normal text-gray-900 dark:border-white/10 dark:bg-white/5 dark:text-white">
              <option value="">Standard</option>{designs.data?.designs.map((d) => <option key={d.id} value={d.id!}>{d.name}</option>)}
            </select>
          </label>
          {options.barrier.on && (options.barrier.groups?.length ?? 0) > 1 && (
            <label className="space-y-1 text-sm font-medium text-gray-700 dark:text-gray-300">Lanes (BioStar access group)
              <select value={draft.accessGroupId} onChange={(e) => set('accessGroupId', e.target.value)} className="w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-normal text-gray-900 dark:border-white/10 dark:bg-white/5 dark:text-white">
                <option value="">Same as visitors</option>{options.barrier.groups!.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
          )}
        </div>
        <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700 dark:text-slate-300">
          <input type="checkbox" checked={draft.reminder} onChange={(e) => set('reminder', e.target.checked)} className="mt-0.5 h-4 w-4 accent-blue-600" />
          <span>Email a reminder the evening before day one<span className="block text-xs text-slate-500">Only to delegates who were emailed their pass.</span></span>
        </label>
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end"><Button type="submit" disabled={busy || !!locked}>{busy ? 'Saving…' : submitLabel}</Button></div>
      </fieldset>
      <aside className="space-y-3">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">How the badge will look</p>
        {design && <BadgePreview settings={design.settings} logo={logo} name="Wanjiru Kariuki" programme={draft.programmeName || draft.name} dates={draft.datesText || datesLine(days)} />}
        <p className="text-xs leading-relaxed text-slate-500">Business-card size, 89 × 54 mm a side. Front on the left, back on the right: cut out, fold in the middle, slide into the holder. The QR here is an example. <Link to="/visitors/events/designs" className="font-medium text-[#004aad] hover:underline dark:text-blue-300">Change badge designs</Link></p>
        {!options.barrier.on && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-200">The flap barriers aren't connected yet. Delegates can be checked in at the desk with the six-digit code on their badge. When the barriers are connected, these badges start working on them.</p>}
      </aside>
    </form>
  );
}
