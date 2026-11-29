import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Copy, Loader2, Mail, MoreHorizontal, Pencil, Plus, Printer, RefreshCw, Trash2, UserRoundCog, X } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { SearchInput } from '../../../components/ui/SearchInput';
import { useApi } from '../../../hooks/useApi';
import { api } from '../../../lib/api';
import { ListSkeleton, MetricStrip, PageHeader, Pill, Segmented } from '../visitorsUi';
import { AddDelegates } from './AddDelegates';
import { DeliverCards, EmailDialog, PrintDialog } from './Deliver';
import { EventDay } from './EventDay';
import { EventForm } from './EventForm';
import { bodyOf, draftFrom, type EventDraft } from './eventDraft';
import { EventReport } from './EventReport';
import { PHASE, badgeNo, download, emailProblem, errText, plural, type Delegate, type EventDetail, type EventOptions, type VisitorEvent } from './eventsApi';

type Tab = 'delegates' | 'day' | 'report' | 'settings';
type Filter = 'all' | 'unprinted' | 'unemailed' | 'failed' | 'in' | 'barrier' | 'removed';

/** One event: its delegates, the event-day view, the report and its settings. */
export function EventPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'delegates';
  const { data, error, refetch } = useApi<EventDetail>(id ? `/visitor-events/${id}` : null, { refetchIntervalMs: 10_000, refetchWhenVisible: true });
  const e = data?.event;
  if (error && !data) return <EmptyState icon={X} title="This event can't be shown" description={error} action={<Link className="text-sm font-semibold text-[#004aad]" to="/visitors/events">Back to events</Link>} />;
  if (!e) return <ListSkeleton />;
  const c = e.counts; const [tone, label] = PHASE[e.phase];
  return (
    <div className="space-y-6">
      <Link to="/visitors/events" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 dark:hover:text-white"><ArrowLeft size={15} />Events</Link>
      <PageHeader eyebrow="Events & badges" title={e.name} live={e.phase === 'OPEN'} intro={<><span className="mr-2 inline-block align-middle"><Pill tone={tone}>{label}</Pill></span>{e.programmeName !== e.name ? `${e.programmeName} · ` : ''}{e.datesLine} · {e.dayStart}–{e.dayEnd} · hosted by {e.hostName}</>} />
      {e.detailsDeletedAt ? (
        <p className="glass-card p-5 text-sm text-slate-600 dark:text-slate-400">The delegates' details were deleted on {new Date(e.detailsDeletedAt).toLocaleDateString()}. {e.summary ? `${e.summary.attended.toLocaleString()} of ${plural(e.summary.delegates, 'delegate')} attended.` : ''}</p>
      ) : (
        <>
          <MetricStrip items={[
            { label: 'Delegates', value: c.delegates.toLocaleString() }, { label: 'Printed', value: c.printed.toLocaleString(), hint: c.delegates - c.printed ? `${(c.delegates - c.printed).toLocaleString()} to print` : undefined },
            { label: 'Emailed', value: c.emailed.toLocaleString(), hint: c.delegates - c.withEmail ? `${(c.delegates - c.withEmail).toLocaleString()} have no email` : undefined },
            ...(data.barrier.on && e.phase !== 'OVER' && e.phase !== 'CANCELLED' ? [{ label: 'On barriers', value: c.onBarriers.toLocaleString(), tone: c.onBarriers >= c.delegates ? 'good' as const : 'warn' as const, hint: data.barrier.online ? undefined : 'Connector offline' }] : []),
            { label: 'Arrived', value: c.arrived.toLocaleString() }, { label: 'In now', value: c.insideNow.toLocaleString(), tone: c.insideNow ? 'good' : 'default' },
          ]} />
          <Segmented label="Event sections" value={tab} onChange={(k) => setParams(k === 'delegates' ? {} : { tab: k }, { replace: true })} options={[{ key: 'delegates', label: 'Delegates' }, { key: 'day', label: 'Event day' }, { key: 'report', label: 'Report' }, { key: 'settings', label: 'Settings' }]} />
          {tab === 'delegates' && <Delegates detail={data} refresh={() => void refetch({ silent: true })} />}
          {tab === 'day' && <EventDay eventId={e.id} />}
          {tab === 'report' && <EventReport eventId={e.id} />}
          {tab === 'settings' && <SettingsTab event={e} refresh={() => void refetch({ silent: true })} />}
        </>
      )}
    </div>
  );
}

const PAGE = 100;
function Delegates({ detail, refresh }: { detail: EventDetail; refresh: () => void }) {
  const e = detail.event;
  const { data, loading, refetch } = useApi<{ delegates: Delegate[]; barrierOn: boolean }>(`/visitor-events/${e.id}/delegates`, { refetchIntervalMs: 10_000, refetchWhenVisible: true });
  const options = useApi<EventOptions>('/visitor-events/options');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [dialog, setDialog] = useState<'print' | 'email' | null>(null);
  const [open, setOpen] = useState<Delegate | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const editable = e.phase !== 'OVER' && e.phase !== 'CANCELLED';
  const all = useMemo(() => data?.delegates ?? [], [data]);
  const live = all.filter((d) => !d.removed);
  const tests: Record<Filter, (d: Delegate) => boolean> = {
    all: (d) => !d.removed, unprinted: (d) => !d.removed && !d.printedAt, unemailed: (d) => !d.removed && !!d.email && !d.emailedAt, failed: (d) => !d.removed && d.email_?.state === 'FAILED', in: (d) => d.inside, barrier: (d) => !d.removed && (d.barrier === 'SENDING' || d.barrier === 'ERROR'), removed: (d) => d.removed,
  };
  const q = search.trim().toLowerCase();
  const shown = all.filter(tests[filter]).filter((d) => !q || [d.name, d.email, d.company, d.role, d.code, badgeNo(d.badgeNumber)].some((x) => x?.toLowerCase().includes(q)));
  const pageRows = shown.slice(page * PAGE, (page + 1) * PAGE);
  useEffect(() => setPage(0), [filter, search]);
  const again = () => { void refetch({ silent: true }); refresh(); };
  const pickedRows = live.filter((d) => picked.has(d.id));
  const count = (f: Filter) => all.filter(tests[f]).length;

  const removePicked = async () => {
    setBusy(true); setError(null);
    try { const r = await api.post<{ removed: number }>(`/visitor-events/${e.id}/remove`, { ids: [...picked] }); setNote(`${plural(r.removed, 'delegate')} removed. Their badges no longer work.`); setPicked(new Set()); again(); } catch (x) { setError(errText(x)); } finally { setBusy(false); }
  };
  const unprint = async () => {
    setBusy(true); setError(null);
    try { const r = await api.post<{ changed: number }>(`/visitor-events/${e.id}/unprinted`, { ids: [...picked] }); setNote(`${plural(r.changed, 'badge')} back on the list to print.`); setPicked(new Set()); again(); } catch (x) { setError(errText(x)); } finally { setBusy(false); }
  };

  if (adding && options.data) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-slate-950 dark:text-white">Add delegates</h2><Button variant="ghost" onClick={() => { setAdding(false); again(); }}><X size={16} />Close</Button></div>
        <AddDelegates eventId={e.id} options={options.data} onDone={(n) => { setAdding(false); setNote(`${plural(n, 'delegate')} added. Print their badges or email their passes.`); setFilter('unprinted'); again(); }} />
      </div>);
  }
  return (
    <div className="space-y-4">
      {note && <p role="status" className="flex items-center justify-between rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900 ring-1 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-200">{note}<button type="button" aria-label="Dismiss" onClick={() => setNote(null)}><X size={15} /></button></p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {editable && live.length > 0 && <DeliverCards event={e} barrierOn={detail.barrier.on} onPrint={() => { setPicked(new Set()); setDialog('print'); }} onEmail={() => { setPicked(new Set()); setDialog('email'); }} />}
      {!loading && live.length === 0 && filter === 'all' ? (
        <EmptyState icon={UserRoundCog} title="No delegates yet" description="Upload the list to create their passes and badges." action={editable ? <Button onClick={() => setAdding(true)} disabled={!options.data}><Plus size={16} />Add delegates</Button> : undefined} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Segmented label="Filter delegates" value={filter} onChange={setFilter} options={([['all', 'All'], ['unprinted', 'To print'], ['unemailed', 'To email'], ['failed', 'Email failed'], ['barrier', 'Not on barriers'], ['in', 'In now'], ['removed', 'Removed']] as [Filter, string][]).filter(([f]) => f === 'all' || f === filter || count(f) > 0).map(([key, label]) => ({ key, label, count: count(key) }))} />
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto"><div className="w-full sm:w-64"><SearchInput aria-label="Search delegates" value={search} onChange={(x) => setSearch(x.target.value)} placeholder="Name, email, company, badge or code" /></div>{editable && <Button size="sm" onClick={() => setAdding(true)} disabled={!options.data}><Plus size={15} />Add</Button>}</div>
          </div>
          {picked.size > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm text-white dark:bg-white/10">
              <span className="mr-2 font-semibold">{plural(picked.size, 'delegate')} selected</span>
              <Button size="sm" variant="secondary" onClick={() => setDialog('print')}><Printer size={14} />Print</Button><Button size="sm" variant="secondary" disabled={!pickedRows.some((d) => d.email)} onClick={() => setDialog('email')}><Mail size={14} />Email</Button>
              {pickedRows.some((d) => d.printedAt) && <Button size="sm" variant="secondary" disabled={busy} onClick={() => void unprint()}><RefreshCw size={14} />Mark not printed</Button>}
              {editable && <ConfirmButton label="Remove" question={`Remove ${plural(picked.size, 'delegate')}? Their badges stop working at once.`} busy={busy} onYes={() => void removePicked()} />}
              <button type="button" className="ml-auto text-white/70 hover:text-white" onClick={() => setPicked(new Set())}>Clear</button>
            </div>)}
          {loading && !data ? <ListSkeleton /> : (
            <div className="glass-card overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead><tr className="border-b border-slate-100 text-xs text-slate-500 dark:border-white/10">
                  <th className="w-10 px-4 py-2.5"><input type="checkbox" aria-label="Select all shown" checked={shown.length > 0 && shown.every((d) => picked.has(d.id))} disabled={filter === 'removed'} onChange={(x) => setPicked(x.target.checked ? new Set(shown.map((d) => d.id)) : new Set())} className="h-4 w-4 accent-blue-600" /></th>
                  <th className="px-2 font-medium">Badge</th><th className="px-2 font-medium">Delegate</th><th className="px-2 font-medium">Status</th><th className="px-2 font-medium">Desk code</th><th className="w-14" /></tr></thead>
                <tbody>{pageRows.map((d) => (
                  <tr key={d.id} className={`border-b border-slate-50 dark:border-white/5 ${d.removed ? 'opacity-60' : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.02]'}`}>
                    <td className="px-4 py-3"><input type="checkbox" aria-label={`Select ${d.name}`} disabled={d.removed} checked={picked.has(d.id)} onChange={(x) => { const n = new Set(picked); if (x.target.checked) n.add(d.id); else n.delete(d.id); setPicked(n); }} className="h-4 w-4 accent-blue-600" /></td>
                    <td className="px-2 tabular-nums text-slate-500">{badgeNo(d.badgeNumber)}</td>
                    <td className="px-2 py-2.5"><p className="font-semibold text-slate-950 dark:text-white">{d.name}{d.role && <span className="ml-2 text-xs font-medium text-violet-700 dark:text-violet-300">{d.role}</span>}</p><p className="text-xs text-slate-500">{[d.email ?? 'no email', d.company].filter(Boolean).join(' · ')}</p></td>
                    <td className="px-2"><span className="flex flex-wrap gap-1">
                      {d.removed && <Pill tone="gray">{d.replaced ? 'Replaced' : 'Removed'}</Pill>}
                      {d.barrier === 'ON' && <Pill tone="green">On barriers</Pill>}{d.barrier === 'SENDING' && <Pill tone="amber">Sending to barriers</Pill>}{d.barrier === 'ERROR' && <span title={d.barrierError ?? ''}><Pill tone="red">Barrier problem</Pill></span>}{d.barrier === 'SUSPENDED' && <Pill tone="red">Suspended by ICT</Pill>}
                      {!d.removed && (d.printedAt ? <Pill tone="blue">Printed{d.printCount > 1 ? ` ×${d.printCount}` : ''}</Pill> : <Pill>Not printed</Pill>)}
                      {d.email_?.state === 'FAILED' ? <span title={emailProblem(d.email_.reason)}><Pill tone="red">Email failed</Pill></span> : d.email_?.state === 'QUEUED' ? <Pill tone="amber">Email on its way</Pill> : d.email_ ? <Pill tone="blue">{d.email_.state === 'DELIVERED' ? 'Email delivered' : 'Emailed'}</Pill> : null}
                      {d.inside ? <Pill tone="green">In now</Pill> : d.arrivedToday ? <Pill tone="violet">Came today</Pill> : d.daysAttended ? <Pill tone="violet">{plural(d.daysAttended, 'day')} attended</Pill> : null}
                    </span></td>
                    <td className="px-2 font-mono text-xs tracking-widest text-slate-600 dark:text-slate-300">{d.code ? `${d.code.slice(0, 3)} ${d.code.slice(3)}` : ''}</td>
                    <td className="pr-3 text-right">{!d.removed && <button type="button" aria-label={`Options for ${d.name}`} onClick={() => setOpen(d)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"><MoreHorizontal size={17} /></button>}</td>
                  </tr>))}</tbody>
              </table>
              {shown.length === 0 && <p className="px-5 py-8 text-center text-sm text-slate-500">Nobody matches.</p>}
              {shown.length > PAGE && <div className="flex items-center justify-between px-5 py-3 text-sm text-slate-500"><span>{page * PAGE + 1}–{Math.min(shown.length, (page + 1) * PAGE)} of {shown.length.toLocaleString()}</span><span className="flex gap-2"><Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button><Button size="sm" variant="secondary" disabled={(page + 1) * PAGE >= shown.length} onClick={() => setPage(page + 1)}>Next</Button></span></div>}
            </div>)}
        </>
      )}
      {dialog === 'print' && <PrintDialog event={e} open selected={picked.size ? [...picked] : undefined} onClose={() => setDialog(null)} onPrinted={again} />}
      {dialog === 'email' && <EmailDialog event={e} open selected={picked.size ? [...picked] : undefined} selectedWithEmail={pickedRows.filter((d) => d.email).length} onClose={() => setDialog(null)} onSent={again} />}
      {open && <DelegateDialog event={e} delegate={open} editable={editable} onClose={() => setOpen(null)} onChanged={(m) => { setOpen(null); setNote(m); again(); }} />}
    </div>
  );
}

export function ConfirmButton({ label, question, busy, onYes }: { label: string; question: string; busy?: boolean; onYes: () => void }) {
  const [asking, setAsking] = useState(false);
  return asking
    ? <span className="flex flex-wrap items-center gap-2 text-sm">{question}<Button size="sm" variant="danger" disabled={busy} onClick={() => { setAsking(false); onYes(); }}>{busy ? <Loader2 size={14} className="animate-spin" /> : 'Yes'}</Button><Button size="sm" variant="secondary" onClick={() => setAsking(false)}>No</Button></span>
    : <Button size="sm" variant="danger" disabled={busy} onClick={() => setAsking(true)}><Trash2 size={14} />{label}</Button>;
}

function DelegateDialog({ event, delegate: d, editable, onClose, onChanged }: { event: VisitorEvent; delegate: Delegate; editable: boolean; onClose: () => void; onChanged: (note: string) => void }) {
  const [mode, setMode] = useState<'menu' | 'edit' | 'substitute' | 'reprint'>('menu');
  const [f, setF] = useState({ name: d.name, email: d.email ?? '', phone: d.phone ?? '', company: d.company ?? '', role: d.role ?? '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<string>) => { setBusy(true); setError(null); try { onChanged(await fn()); } catch (x) { setError(errText(x)); } finally { setBusy(false); } };
  const body = () => ({ name: f.name, email: f.email || null, phone: f.phone || null, company: f.company || null, role: f.role || null });
  const printRun = async (r: { id: string }) => { await download(`/visitor-events/${event.id}/print/${r.id}/1`); };
  const fields = (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2"><Input label="Full name" value={f.name} onChange={(x) => setF({ ...f, name: x.target.value })} /></div>
      <Input label="Email" type="email" value={f.email} onChange={(x) => setF({ ...f, email: x.target.value })} /><Input label="Phone" value={f.phone} onChange={(x) => setF({ ...f, phone: x.target.value })} /><Input label="Company" value={f.company} onChange={(x) => setF({ ...f, company: x.target.value })} /><Input label="Role" value={f.role} onChange={(x) => setF({ ...f, role: x.target.value })} placeholder="Speaker, VIP… or blank" />
    </div>);
  const action = (icon: React.ReactNode, title: string, help: string, onClick: () => void) => (
    <button type="button" disabled={busy} onClick={onClick} className="flex w-full items-start gap-3 rounded-xl px-4 py-3 text-left ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-50 dark:ring-white/10 dark:hover:bg-white/5"><span className="mt-0.5 text-[#004aad] dark:text-blue-300">{icon}</span><span><span className="block text-sm font-semibold text-slate-950 dark:text-white">{title}</span><span className="block text-xs text-slate-500">{help}</span></span></button>);
  return (
    <Modal open onClose={onClose} title={mode === 'menu' ? d.name : mode === 'edit' ? 'Correct details' : mode === 'reprint' ? 'Lost badge' : `Someone in place of ${d.name}`}>
      <div className="space-y-3">
        {mode === 'menu' && <>
          <p className="text-sm text-slate-500">Badge {badgeNo(d.badgeNumber)} · desk code {d.code}{d.email_?.state === 'FAILED' ? ` · email failed: ${emailProblem(d.email_.reason)}` : ''}</p>
          {action(<Printer size={17} />, 'Print this badge', 'The same badge and QR again, for example a spoiled sheet.', () => void run(async () => { await printRun(await api.post(`/visitor-events/${event.id}/print`, { which: 'selected', ids: [d.id] })); return `${d.name}'s badge downloaded.`; }))}
          {editable && action(<Pencil size={17} />, 'Correct details', 'A misspelled name, email or role. The QR stays the same.', () => setMode('edit'))}
          {editable && d.email && action(<Mail size={17} />, d.emailedAt ? 'Resend the email' : 'Email the pass', d.email, () => void run(async () => { await api.post(`/visitor-events/${event.id}/email`, { which: 'selected', ids: [d.id] }); return `Email on its way to ${d.email}.`; }))}
          {editable && action(<Copy size={17} />, 'Lost badge: reprint', 'The old QR stops working within seconds and a new badge prints.', () => setMode('reprint'))}
          {editable && action(<UserRoundCog size={17} />, 'Someone is coming instead', 'This badge stops working; the new person gets their own.', () => { setF({ name: '', email: '', phone: '', company: d.company ?? '', role: d.role ?? '' }); setMode('substitute'); })}
          {editable && <div className="pt-1"><ConfirmButton label="Remove from event" question="Their badge stops working at once. Remove?" busy={busy} onYes={() => void run(async () => { await api.post(`/visitor-events/${event.id}/remove`, { ids: [d.id] }); return `${d.name} was removed.`; })} /></div>}
        </>}
        {mode === 'edit' && <>{fields}<div className="flex justify-end gap-2 pt-2"><Button variant="ghost" onClick={() => setMode('menu')}>Back</Button><Button disabled={busy || f.name.trim().length < 2} onClick={() => void run(async () => { const r = await api.put<{ reprintSuggested: boolean }>(`/visitor-events/${event.id}/delegates/${d.id}`, body()); if (r.reprintSuggested) await api.post(`/visitor-events/${event.id}/unprinted`, { ids: [d.id] }); return r.reprintSuggested ? 'Saved. Their badge is back on the list to print, with the same QR.' : 'Saved.'; })}>Save</Button></div></>}
        {mode === 'substitute' && <>{fields}<div className="flex justify-end gap-2 pt-2"><Button variant="ghost" onClick={() => setMode('menu')}>Back</Button><Button disabled={busy || f.name.trim().length < 2} onClick={() => void run(async () => { const r = await api.post<{ id: string }>(`/visitor-events/${event.id}/delegates/${d.id}/substitute`, body()); await printRun(await api.post(`/visitor-events/${event.id}/print`, { which: 'selected', ids: [r.id] })); return `${f.name.trim()} replaces ${d.name}. The new badge downloaded.`; })}>Replace and print</Button></div></>}
        {mode === 'reprint' && <><p className="text-sm text-slate-600 dark:text-slate-400">The lost badge and its desk code stop working everywhere, and {d.name} gets a new badge. Their emailed pass shows the new QR by itself.</p><div className="flex justify-end gap-2 pt-2"><Button variant="ghost" onClick={() => setMode('menu')}>Back</Button><Button disabled={busy} onClick={() => void run(async () => { await printRun(await api.post(`/visitor-events/${event.id}/delegates/${d.id}/reprint`)); return `${d.name}'s new badge downloaded. The old one no longer works.`; })}><Printer size={15} />Reprint</Button></div></>}
        {busy && <p className="flex items-center gap-2 text-sm text-slate-500" role="status"><Loader2 size={15} className="animate-spin" />Working…</p>}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}

function SettingsTab({ event: e, refresh }: { event: VisitorEvent; refresh: () => void }) {
  const { data: options } = useApi<EventOptions>('/visitor-events/options');
  const [draft, setDraft] = useState<EventDraft>(() => draftFrom(e));
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const over = e.phase === 'OVER' || e.phase === 'CANCELLED';
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setError(null); try { await fn(); refresh(); } catch (x) { setError(errText(x)); } finally { setBusy(false); } };
  if (!options) return <ListSkeleton rows={3} />;
  return (
    <div className="space-y-6">
      {note && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900 ring-1 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-200">{note}</p>}
      <EventForm draft={draft} setDraft={setDraft} options={options} submitLabel="Save changes" locked={e.phase === 'CANCELLED' ? 'This event was cancelled.' : null}
        onSubmit={async () => { const r = await api.put<VisitorEvent>(`/visitor-events/${e.id}`, bodyOf(draft)); setNote(r.reprintSuggested ? `Saved, and every badge on the barriers is being updated. The badge itself changed, so ${plural(r.reprintSuggested, 'printed badge')} may need printing again (the QR stays the same).` : 'Saved. Badges on the barriers are updated by themselves.'); refresh(); }} />
      <section className="glass-card space-y-4 p-5">
        <h2 className="font-semibold text-slate-950 dark:text-white">{over ? 'Delegates\' details' : 'Cancel this event'}</h2>
        {over ? (
          <><p className="text-sm text-slate-600 dark:text-slate-400">Names, contact details and visit times are kept until someone deletes them here, or until the automatic deletion set in Visitor settings. The event keeps its name, dates and how many attended.</p><ConfirmButton label="Delete delegates' details" question="This can't be undone. Delete them?" busy={busy} onYes={() => void act(() => api.post(`/visitor-events/${e.id}/delete-details`))} /></>
        ) : (
          <><p className="text-sm text-slate-600 dark:text-slate-400">Every badge stops working at once and unsent emails are stopped. Delegates are not told.</p><ConfirmButton label="Cancel event" question="Cancel the event and stop every badge?" busy={busy} onYes={() => void act(() => api.post(`/visitor-events/${e.id}/cancel`))} /></>
        )}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </section>
    </div>
  );
}
