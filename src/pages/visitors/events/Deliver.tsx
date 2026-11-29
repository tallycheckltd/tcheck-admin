import { useState } from 'react';
import { CheckCircle2, Download, FileText, Loader2, Mail, Printer, Ruler } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import { api } from '../../../lib/api';
import { ROWS } from './badgeLayout';
import { download, errText, plural, type VisitorEvent } from './eventsApi';

interface Run { id: string; badges: number; sheets: number; files: number; format: 'PDF' | 'WORD' }

/** Print some badges: what, in what order, PDF or Word; then the file(s). */
export function PrintDialog({ event, open, onClose, onPrinted, selected }: { event: VisitorEvent; open: boolean; onClose: () => void; onPrinted: () => void; selected?: string[] }) {
  const unprinted = Math.max(0, event.counts.delegates - event.counts.printed);
  const [which, setWhich] = useState<'all' | 'unprinted' | 'selected'>(selected?.length ? 'selected' : unprinted && event.counts.printed ? 'unprinted' : 'all');
  const [sort, setSort] = useState<'surname' | 'firstname' | 'upload'>('surname');
  const [format, setFormat] = useState<'PDF' | 'WORD'>('PDF');
  const [paper, setPaper] = useState<'A4' | 'LETTER'>(event.paper);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [got, setGot] = useState<number[]>([]);
  const count = which === 'all' ? event.counts.delegates : which === 'unprinted' ? unprinted : selected?.length ?? 0;
  const sheets = Math.ceil(count / ROWS[paper]);

  const getFile = async (r: Run, part: number) => {
    setBusy(`Making ${r.files > 1 ? `file ${part} of ${r.files}` : 'the file'}…`); setError(null);
    try { await download(`/visitor-events/${event.id}/print/${r.id}/${part}`); setGot((g) => [...g, part]); } catch (e) { setError(errText(e)); } finally { setBusy(null); }
  };
  const start = async () => {
    setBusy('Getting the badges ready…'); setError(null);
    try {
      const r = await api.post<Run>(`/visitor-events/${event.id}/print`, { which, sort, format, paper, ...(which === 'selected' ? { ids: selected } : {}) });
      setRun(r); onPrinted();
      await getFile(r, 1);
    } catch (e) { setError(errText(e)); } finally { setBusy(null); }
  };
  const testPage = async () => { setBusy('Making the test page…'); setError(null); try { await download(`/visitor-events/${event.id}/test-page?paper=${paper}`); } catch (e) { setError(errText(e)); } finally { setBusy(null); } };
  const close = () => { setRun(null); setGot([]); setError(null); onClose(); };
  const opt = (v: typeof which, label: string, n: number) => (
    <label className={`flex cursor-pointer items-center justify-between rounded-xl px-4 py-2.5 text-sm ring-1 ${which === v ? 'bg-blue-50 font-semibold text-[#004aad] ring-blue-600/30 dark:bg-blue-500/15 dark:text-blue-200' : 'text-slate-700 ring-slate-200 dark:text-slate-300 dark:ring-white/10'} ${n === 0 ? 'opacity-50' : ''}`}>
      <span className="flex items-center gap-2.5"><input type="radio" name="which" checked={which === v} disabled={n === 0} onChange={() => setWhich(v)} className="accent-blue-600" />{label}</span><span className="tabular-nums">{n.toLocaleString()}</span>
    </label>);

  return (
    <Modal open={open} onClose={close} title="Print badges">
      {run ? (
        <div className="space-y-4">
          <p className="flex items-center gap-2 font-semibold text-slate-950 dark:text-white"><CheckCircle2 size={18} className="text-emerald-600" />{plural(run.badges, 'badge')} on {plural(run.sheets, 'sheet')}</p>
          {run.files > 1 && <div className="grid gap-2 sm:grid-cols-2">{Array.from({ length: run.files }, (_, i) => i + 1).map((p) => <Button key={p} size="sm" variant={got.includes(p) ? 'secondary' : 'primary'} disabled={!!busy} onClick={() => void getFile(run, p)}><Download size={14} />File {p} of {run.files}{got.includes(p) ? ' ✓' : ''}</Button>)}</div>}
          {run.files === 1 && <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => void getFile(run, 1)}><Download size={14} />Download again</Button>}
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-400"><li>Open the file and print at <strong>100% (“Actual size”)</strong>, one-sided, on normal paper.</li><li>Cut along the dashed lines.</li><li>Fold in the middle and slide into the holder, name to the front.</li></ol>
          {busy && <p className="flex items-center gap-2 text-sm text-slate-500" role="status"><Loader2 size={15} className="animate-spin" />{busy}</p>}
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end"><Button onClick={close}>Done</Button></div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-2">{opt('all', 'All badges', event.counts.delegates)}{opt('unprinted', 'Only those not printed yet', unprinted)}{!!selected?.length && opt('selected', 'Only the ones selected', selected.length)}</div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-sm text-slate-700 dark:text-slate-300">Order<select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-white/5"><option value="surname">By surname</option><option value="firstname">By first name</option><option value="upload">As uploaded</option></select></label>
            <label className="space-y-1 text-sm text-slate-700 dark:text-slate-300">Paper<select value={paper} onChange={(e) => setPaper(e.target.value as typeof paper)} className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-white/5"><option value="A4">A4</option><option value="LETTER">Letter</option></select></label>
            <label className="space-y-1 text-sm text-slate-700 dark:text-slate-300">File<select value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-white/5"><option value="PDF">PDF (exact size)</option><option value="WORD">Word file</option></select></label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:bg-white/5 dark:text-slate-400"><span>First time on this printer? Print the test page and measure the line.</span><Button size="sm" variant="ghost" disabled={!!busy} onClick={() => void testPage()}><Ruler size={14} />Test page</Button></div>
          {busy && <p className="flex items-center gap-2 text-sm text-slate-500" role="status"><Loader2 size={15} className="animate-spin" />{busy}</p>}
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={close}>Cancel</Button><Button disabled={!!busy || !count} onClick={() => void start()}><Printer size={16} />Print {plural(count, 'badge')} ({plural(sheets, 'sheet')})</Button></div>
        </div>
      )}
    </Modal>
  );
}

export function EmailDialog({ event, open, onClose, onSent, selected, selectedWithEmail }: { event: VisitorEvent; open: boolean; onClose: () => void; onSent: () => void; selected?: string[]; selectedWithEmail?: number }) {
  const fresh = Math.max(0, event.counts.withEmail - event.counts.emailed);
  const [which, setWhich] = useState<'new' | 'all' | 'selected'>(selected?.length ? 'selected' : fresh ? 'new' : 'all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ queued: number; noEmail: number; minutes: number } | null>(null);
  const count = which === 'new' ? fresh : which === 'all' ? event.counts.withEmail : selectedWithEmail ?? 0;
  const noEmail = event.counts.delegates - event.counts.withEmail;
  const send = async () => {
    setBusy(true); setError(null);
    try { setDone(await api.post(`/visitor-events/${event.id}/email`, { which, ...(which === 'selected' ? { ids: selected } : {}) })); onSent(); } catch (e) { setError(errText(e)); } finally { setBusy(false); }
  };
  const close = () => { setDone(null); setError(null); onClose(); };
  return (
    <Modal open={open} onClose={close} title="Email passes">
      {done ? (
        <div className="space-y-4"><p className="flex items-center gap-2 font-semibold text-slate-950 dark:text-white"><CheckCircle2 size={18} className="text-emerald-600" />{plural(done.queued, 'email')} on the way</p>
          <p className="text-sm text-slate-600 dark:text-slate-400">{done.queued > 60 ? `They go out one a second, so the last leaves in about ${plural(done.minutes, 'minute')}. You can close this page.` : 'They go out within a minute.'}{done.noEmail ? ` ${plural(done.noEmail, 'delegate')} ${done.noEmail === 1 ? 'has' : 'have'} no email.` : ''}</p>
          <div className="flex justify-end"><Button onClick={close}>Done</Button></div></div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">Each delegate gets the event days, their desk code and a link to their pass. {event.replyToEmail ? <>Replies go to <strong>{event.replyToEmail}</strong>.</> : 'Add a reply address in Settings so answers reach you.'}</p>
          <div className="space-y-2">
            {([['new', 'Those not emailed yet', fresh], ['all', 'Everyone again', event.counts.withEmail], ...(selected?.length ? [['selected', 'Only the ones selected', selectedWithEmail ?? 0]] : [])] as ['new' | 'all' | 'selected', string, number][]).map(([v, label, n]) => (
              <label key={v} className={`flex cursor-pointer items-center justify-between rounded-xl px-4 py-2.5 text-sm ring-1 ${which === v ? 'bg-blue-50 font-semibold text-[#004aad] ring-blue-600/30 dark:bg-blue-500/15 dark:text-blue-200' : 'text-slate-700 ring-slate-200 dark:text-slate-300 dark:ring-white/10'} ${n === 0 ? 'opacity-50' : ''}`}>
                <span className="flex items-center gap-2.5"><input type="radio" name="ewhich" checked={which === v} disabled={n === 0} onChange={() => setWhich(v)} className="accent-blue-600" />{label}</span><span className="tabular-nums">{n.toLocaleString()}</span></label>))}
          </div>
          {noEmail > 0 && <p className="text-xs text-slate-500">{plural(noEmail, 'delegate')} without an email get{noEmail === 1 ? 's' : ''} a printed badge only.</p>}
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={close}>Cancel</Button><Button disabled={busy || !count} onClick={() => void send()}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />}Email {count.toLocaleString()}{which !== 'selected' && noEmail ? ` (${noEmail.toLocaleString()} have no email)` : ''}</Button></div>
        </div>
      )}
    </Modal>
  );
}

/** Step 5: the two ways to get a badge to someone, each with how many it covers. */
export function DeliverCards({ event, barrierOn, onPrint, onEmail }: { event: VisitorEvent; barrierOn: boolean; onPrint: () => void; onEmail: () => void }) {
  const c = event.counts;
  const unprinted = c.delegates - c.printed; const fresh = c.withEmail - c.emailed; const noEmail = c.delegates - c.withEmail;
  const sheets = Math.ceil((unprinted || c.delegates) / ROWS[event.paper]);
  const pct = c.delegates ? Math.round((c.onBarriers / c.delegates) * 100) : 0;
  return (
    <div className="space-y-4">
      {barrierOn && (
        <div className="glass-card p-5">
          <p className="text-sm font-semibold text-slate-950 dark:text-white">{c.onBarriers >= c.delegates ? `All ${c.delegates.toLocaleString()} badges are on the barriers` : `Sending badges to the barriers: ${c.onBarriers.toLocaleString()} of ${c.delegates.toLocaleString()}`}</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div className={`h-full rounded-full transition-all ${pct === 100 ? 'bg-emerald-500' : 'bg-[#004aad]'}`} style={{ width: `${pct}%` }} /></div>
          {pct < 100 && <p className="mt-2 text-xs text-slate-500">About a second each. This runs by itself; you can print, email or close the page.</p>}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <button type="button" onClick={onPrint} className="glass-card group p-6 text-left transition-shadow hover:shadow-lg"><Printer size={26} className="text-[#004aad] dark:text-blue-300" /><p className="mt-3 text-lg font-semibold text-slate-950 dark:text-white">{unprinted && c.printed ? `Print the ${unprinted.toLocaleString()} not yet printed` : `Print ${plural(c.delegates, 'badge')}`}</p><p className="mt-1 text-sm text-slate-500">{plural(sheets, 'sheet')} of {event.paper === 'A4' ? 'A4' : 'Letter'}, one-sided, normal paper</p></button>
        <button type="button" onClick={onEmail} className="glass-card group p-6 text-left transition-shadow hover:shadow-lg"><Mail size={26} className="text-[#004aad] dark:text-blue-300" /><p className="mt-3 text-lg font-semibold text-slate-950 dark:text-white">{fresh && c.emailed ? `Email the ${fresh.toLocaleString()} not yet emailed` : `Email ${plural(c.withEmail, 'pass', 'passes')}`}</p><p className="mt-1 text-sm text-slate-500">{noEmail ? `${noEmail.toLocaleString()} ${noEmail === 1 ? 'has' : 'have'} no email` : 'Everyone has an email'}</p></button>
      </div>
      <p className="flex items-center gap-2 text-xs text-slate-500"><FileText size={14} />Delegates can use the printed badge, the pass on their phone, or both. They carry the same code.</p>
    </div>
  );
}
