import { useCallback, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardPaste, Download, FileSpreadsheet, Loader2, Merge, Plus, Trash2, Users } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { api } from '../../../lib/api';
import { errText, plural, type EventOptions } from './eventsApi';
import { FRONT, fitName } from './badgeLayout';
import { FIELD_LABEL, MAX_ROWS, buildRows, checkRows, downloadTemplate, guessColumns, mergeRows, parseText, readFile, toSheet, type Field, type Problem, type Row, type Sheet } from './rows';

/**
 * Steps 2–4: give Tcheck the list (Excel, CSV, pasted cells or a programme), check it in a table, create
 * the passes. Problems are fixed here, not back in Excel.
 */
type Step = 'add' | 'columns' | 'check';
const HARD = new Set(['NO_NAME', 'BAD_EMAIL', 'BLOCKED', 'DUPLICATE', 'ALREADY_ON_EVENT', 'LONG']);
const PAGE = 100;

export function AddDelegates({ eventId, options, onDone, onStep }: { eventId: string; options: EventOptions; onDone: (added: number) => void; onStep?: (s: Step) => void }) {
  const [step, setStepRaw] = useState<Step>('add');
  const setStep = useCallback((s: Step) => { setStepRaw(s); onStep?.(s); }, [onStep]);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [cols, setCols] = useState<Field[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [serverProblems, setServerProblems] = useState<Problem[]>([]);
  const [keep, setKeep] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<'all' | 'problems'>('all');
  const [page, setPage] = useState(0);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState('');
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // One key per upload: sending it twice (a dropped connection) never adds anyone twice.
  const [batch] = useState(() => crypto.randomUUID().slice(0, 12));
  const nextKey = useRef(0);

  const takeSheet = (s: Sheet) => {
    if (s.body.length > MAX_ROWS) { setError(`This list has ${s.body.length.toLocaleString()} rows. An event can take ${MAX_ROWS.toLocaleString()}.`); return; }
    setSheet(s); setCols(guessColumns(s)); setStep('columns'); setError(null);
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy('Reading the file…'); setError(null);
    try { takeSheet(await readFile(f)); } catch (e) { setError(errText(e)); } finally { setBusy(null); if (fileRef.current) fileRef.current.value = ''; }
  };
  const onPaste = () => {
    const s = toSheet(parseText(pasted), 'Pasted rows');
    if (!s.body.length) { setError('Nothing to read there. Copy the rows in Excel, with the headings, and paste them here.'); return; }
    takeSheet(s);
  };
  const onProgramme = async (id: string) => {
    if (!id) return;
    setBusy('Getting the programme members…'); setError(null);
    try {
      const r = await api.get<{ programme: string; rows: Row[] }>(`/visitor-events/programmes/${id}/rows`);
      if (!r.rows.length) { setError('This programme has no active members.'); return; }
      await startCheck(r.rows);
    } catch (e) { setError(errText(e)); } finally { setBusy(null); }
  };
  const startCheck = async (list: Row[]) => {
    setRows(list); setPage(0); setKeep(new Set()); setServerProblems([]);
    setStep('check');
    setFilter(checkRows(list).length ? 'problems' : 'all');
    await serverCheck(list);
  };
  const serverCheck = useCallback(async (list: Row[]) => {
    if (!list.length) return;
    setBusy('Checking against Tcheck…');
    try {
      const r = await api.post<{ problems: Problem[] }>(`/visitor-events/${eventId}/delegates/check`, { rows: list });
      setServerProblems(r.problems.filter((p) => p.code === 'BLOCKED' || p.code === 'ALREADY_ON_EVENT'));
    } catch (e) { setError(errText(e)); } finally { setBusy(null); }
  }, [eventId]);

  const problems = useMemo(() => {
    const m = new Map<string, Problem[]>();
    for (const p of [...checkRows(rows), ...serverProblems]) {
      if ((p.code === 'DUPLICATE' || p.code === 'ALREADY_ON_EVENT') && keep.has(p.key)) continue;
      const l = m.get(p.key); if (l) l.push(p); else m.set(p.key, [p]);
    }
    return m;
  }, [rows, serverProblems, keep]);
  const blocking = useMemo(() => rows.filter((r) => problems.get(r.key)?.some((p) => HARD.has(p.code))).length, [rows, problems]);
  const ready = rows.length - blocking;
  const noEmail = rows.filter((r) => !r.email).length;
  const longNames = useMemo(() => rows.filter((r) => r.name.length > 24 && fitName(r.name, 24).size < 14).length, [rows]);
  // A row being fixed stays in view until the filter is tapped again (it must not vanish mid-word).
  const [sticky, setSticky] = useState<Set<string>>(new Set());
  if (filter === 'problems') { const fresh = [...problems.keys()].filter((k) => !sticky.has(k)); if (fresh.length) setSticky(new Set([...sticky, ...fresh])); }
  const shown = filter === 'problems' ? rows.filter((r) => problems.has(r.key) || sticky.has(r.key)) : rows;
  const pageRows = shown.slice(page * PAGE, (page + 1) * PAGE);

  const edit = (key: string, patch: Partial<Row>) => { setRows((l) => l.map((r) => (r.key === key ? { ...r, ...patch } : r))); setServerProblems((l) => l.filter((p) => p.key !== key)); };
  const drop = (key: string) => setRows((l) => l.filter((r) => r.key !== key));
  const merge = (p: Problem) => setRows((l) => { const a = l.find((r) => r.key === p.otherKey); const b = l.find((r) => r.key === p.key); return a && b ? l.filter((r) => r.key !== b.key).map((r) => (r.key === a.key ? mergeRows(a, b) : r)) : l; });
  const addRow = () => { nextKey.current += 1; setRows((l) => [...l, { key: `${batch}-new-${nextKey.current}`, name: '' }]); setFilter('all'); setPage(Math.floor(rows.length / PAGE)); };

  const create = async () => {
    const good = rows.filter((r) => !problems.get(r.key)?.some((p) => HARD.has(p.code)));
    if (!good.length) return;
    setBusy(`Creating ${plural(good.length, 'pass', 'passes')}…`); setError(null);
    try {
      const r = await api.post<{ added: number; alreadyAdded: number; refused: Problem[] }>(`/visitor-events/${eventId}/delegates`, { rows: good, allowDuplicates: keep.size > 0 });
      if (r.refused.length) {
        const bad = new Set(r.refused.map((x) => x.key));
        setServerProblems(r.refused); setRows((l) => l.filter((x) => bad.has(x.key) || problems.get(x.key)?.some((p) => HARD.has(p.code))));
        setFilter('problems');
        setError(`${plural(r.added, 'pass', 'passes')} created. ${plural(r.refused.length, 'row')} below still ${r.refused.length === 1 ? 'needs' : 'need'} fixing.`);
        if (!r.added) return;
      }
      if (!r.refused.length) onDone(r.added + r.alreadyAdded);
    } catch (e) { setError(`${errText(e)} You can press Create again: nobody is added twice.`); } finally { setBusy(null); }
  };

  if (step === 'add') {
    return (
      <div className="space-y-4">
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); void onFile(e.dataTransfer.files[0]); }}
          className={`rounded-3xl border-2 border-dashed px-6 py-12 text-center transition-colors ${drag ? 'border-[#004aad] bg-blue-50 dark:bg-blue-500/10' : 'border-slate-300 bg-white dark:border-white/15 dark:bg-white/[0.03]'}`}>
          <FileSpreadsheet size={36} className="mx-auto text-[#004aad] dark:text-blue-300" />
          <p className="mt-3 text-lg font-semibold text-slate-950 dark:text-white">Drop the delegate list here</p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Excel (.xlsx) or CSV. Only a name is needed; email, phone, company and role are optional.</p>
          <input ref={fileRef} type="file" accept=".xlsx,.xlsm,.xls,.csv,.tsv,.txt" className="sr-only" aria-label="Choose a delegate list" onChange={(e) => void onFile(e.target.files?.[0])} />
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button type="button" onClick={() => fileRef.current?.click()} disabled={!!busy}>{busy ? <><Loader2 size={16} className="animate-spin" />{busy}</> : 'Choose a file'}</Button>
            <Button type="button" variant="secondary" onClick={() => setPasting((x) => !x)}><ClipboardPaste size={16} />Paste from a spreadsheet</Button>
            <Button type="button" variant="ghost" onClick={() => void downloadTemplate()}><Download size={16} />Download template</Button>
          </div>
        </div>
        {pasting && (
          <div className="glass-card space-y-3 p-5">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300" htmlFor="paste-rows">Copy the rows in Excel (with the headings) and paste them here</label>
            <textarea id="paste-rows" value={pasted} onChange={(e) => setPasted(e.target.value)} rows={7} className="w-full rounded-xl border border-gray-200 bg-white p-3 font-mono text-xs text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-white" placeholder={'Name\tEmail\nWanjiru Kariuki\twanjiru@example.com'} />
            <div className="flex justify-end"><Button type="button" size="sm" onClick={onPaste} disabled={!pasted.trim()}>Use these rows</Button></div>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {options.programmes.length > 0 && (
            <div className="glass-card p-5">
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-white"><Users size={16} />Add from a programme</p>
              <p className="mt-1 text-xs text-slate-500">People already in Tcheck, with no retyping.</p>
              <select aria-label="Programme" defaultValue="" disabled={!!busy} onChange={(e) => void onProgramme(e.target.value)} className="mt-3 w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm text-gray-900 dark:border-white/10 dark:bg-white/5 dark:text-white">
                <option value="">Choose a programme…</option>{options.programmes.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.members})</option>)}
              </select>
            </div>
          )}
          <div className="glass-card p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-white"><Plus size={16} />Type them in</p>
            <p className="mt-1 text-xs text-slate-500">For a handful of people, or someone added on the day.</p>
            <Button type="button" size="sm" variant="secondary" className="mt-3" onClick={() => { setRows([]); setStep('check'); setFilter('all'); setTimeout(addRow, 0); }}>Add one by one</Button>
          </div>
        </div>
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      </div>
    );
  }

  if (step === 'columns' && sheet) {
    const hasName = cols.includes('name') || cols.includes('firstName');
    return (
      <div className="space-y-4">
        <div className="glass-card overflow-hidden">
          <div className="px-5 py-4"><p className="font-semibold text-slate-950 dark:text-white">Is this right?</p><p className="text-sm text-slate-600 dark:text-slate-400">{plural(sheet.body.length, 'row')} in {sheet.source}. Change a column if Tcheck guessed wrong.</p></div>
          <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead><tr className="border-y border-slate-100 dark:border-white/10">{sheet.headers.map((h, i) => (
              <th key={i} className="min-w-40 px-4 py-3 align-top font-medium"><span className="block truncate text-xs text-slate-500">{h}</span>
                <select aria-label={`What is ${h}?`} value={cols[i]} onChange={(e) => setCols(cols.map((c, k) => (k === i ? e.target.value as Field : c === e.target.value && c !== 'ignore' ? 'ignore' : c)))}
                  className={`mt-1 w-full rounded-lg border px-2 py-1.5 text-sm ${cols[i] === 'ignore' ? 'border-slate-200 text-slate-400 dark:border-white/10' : 'border-blue-300 bg-blue-50 font-semibold text-[#004aad] dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-200'}`}>
                  {(Object.keys(FIELD_LABEL) as Field[]).map((f) => <option key={f} value={f}>{FIELD_LABEL[f]}</option>)}
                </select></th>))}</tr></thead>
            <tbody>{sheet.body.slice(0, 5).map((r, i) => <tr key={i} className="border-b border-slate-50 dark:border-white/5">{r.map((c, k) => <td key={k} className={`max-w-56 truncate px-4 py-2 ${cols[k] === 'ignore' ? 'text-slate-300 dark:text-slate-600' : 'text-slate-800 dark:text-slate-200'}`}>{c}</td>)}</tr>)}</tbody>
          </table></div>
          {sheet.body.length > 5 && <p className="px-5 py-2.5 text-xs text-slate-500">and {(sheet.body.length - 5).toLocaleString()} more</p>}
        </div>
        {!hasName && <p role="alert" className="text-sm text-red-600 dark:text-red-400">Tell Tcheck which column holds the names.</p>}
        <div className="flex justify-between gap-2"><Button type="button" variant="ghost" onClick={() => setStep('add')}>Back</Button><Button type="button" disabled={!hasName} onClick={() => void startCheck(buildRows(sheet, cols, batch))}>Check the list</Button></div>
      </div>
    );
  }

  const inputCls = (bad: boolean) => `w-full min-w-28 rounded-lg border px-2.5 py-1.5 text-sm bg-white dark:bg-white/5 text-slate-900 dark:text-white ${bad ? 'border-rose-400 ring-1 ring-rose-400' : 'border-transparent hover:border-slate-200 focus:border-blue-400 dark:hover:border-white/15'}`;
  return (
    <div className="space-y-4">
      <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4 ring-1 ${blocking ? 'bg-amber-50 ring-amber-600/20 dark:bg-amber-500/10' : 'bg-emerald-50 ring-emerald-600/20 dark:bg-emerald-500/10'}`}>
        <div className="flex items-center gap-3">
          {blocking ? <AlertTriangle size={22} className="shrink-0 text-amber-600" /> : <CheckCircle2 size={22} className="shrink-0 text-emerald-600" />}
          <div><p className="font-semibold text-slate-950 dark:text-white">{ready.toLocaleString()} ready{blocking ? `, ${blocking.toLocaleString()} ${blocking === 1 ? 'needs' : 'need'} a look` : ''}</p>
            <p className="text-sm text-slate-600 dark:text-slate-400">{[noEmail ? `${noEmail.toLocaleString()} without an email (badge only)` : null, longNames ? `${plural(longNames, 'long name')} will print smaller` : null].filter(Boolean).join(' · ') || 'Everything looks good.'}</p></div>
        </div>
        <div className="flex gap-1.5">{(['all', 'problems'] as const).map((f) => <button key={f} type="button" onClick={() => { setFilter(f); setSticky(new Set()); setPage(0); }} className={`rounded-full px-3 py-1 text-sm font-medium ${filter === f ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-600 hover:bg-white/70 dark:text-slate-300'}`}>{f === 'all' ? `All ${rows.length.toLocaleString()}` : `To fix ${problems.size.toLocaleString()}`}</button>)}</div>
      </div>

      <div className="glass-card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-slate-100 text-xs text-slate-500 dark:border-white/10"><th className="px-4 py-2.5 font-medium">Name</th><th className="px-2 font-medium">Email</th><th className="px-2 font-medium">Phone</th><th className="px-2 font-medium">Company</th><th className="px-2 font-medium">Role</th><th className="px-2 font-medium">To fix</th><th className="w-12" /></tr></thead>
          <tbody>{pageRows.map((r) => {
            const ps = problems.get(r.key) ?? []; const has = (c: string) => ps.some((p) => p.code === c); const dup = ps.find((p) => p.code === 'DUPLICATE'); const there = ps.find((p) => p.code === 'ALREADY_ON_EVENT');
            const small = r.name.length > 24 ? fitName(r.name, 24, FRONT.textMax) : null;
            return (
              <tr key={r.key} className={`border-b border-slate-50 dark:border-white/5 ${ps.some((p) => HARD.has(p.code)) ? 'bg-rose-50/60 dark:bg-rose-500/[0.06]' : ''}`}>
                <td className="px-2 py-1"><input aria-label="Name" className={inputCls(has('NO_NAME') || has('LONG'))} value={r.name} onChange={(e) => edit(r.key, { name: e.target.value })} placeholder="Full name" />{small && small.size < 16 && <span className="px-2.5 text-[11px] text-slate-500">prints on {small.lines.length === 2 ? 'two lines' : 'one line'}, size {Math.round(small.size)}</span>}</td>
                <td className="px-1 py-1"><input aria-label="Email" className={inputCls(has('BAD_EMAIL'))} value={r.email ?? ''} onChange={(e) => edit(r.key, { email: e.target.value || null })} /></td>
                <td className="px-1 py-1"><input aria-label="Phone" className={inputCls(has('BAD_PHONE'))} value={r.phone ?? ''} onChange={(e) => edit(r.key, { phone: e.target.value || null })} /></td>
                <td className="px-1 py-1"><input aria-label="Company" className={inputCls(false)} value={r.company ?? ''} onChange={(e) => edit(r.key, { company: e.target.value || null })} /></td>
                <td className="px-1 py-1"><input aria-label="Role" className={inputCls(false)} value={r.role ?? ''} onChange={(e) => edit(r.key, { role: e.target.value || null })} /></td>
                <td className="whitespace-nowrap px-2 py-1 text-xs">
                  {ps.length === 0 && filter === 'problems' && <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300"><CheckCircle2 size={13} />Fixed</span>}
                  {ps.map((p) => <span key={p.code} className={`block font-medium ${HARD.has(p.code) ? 'text-rose-700 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300'}`}>{p.message}</span>)}
                  {dup && <span className="mt-0.5 flex gap-2"><button type="button" className="inline-flex items-center gap-1 font-semibold text-[#004aad] hover:underline dark:text-blue-300" onClick={() => merge(dup)}><Merge size={12} />Merge</button><button type="button" className="font-semibold text-slate-500 hover:underline" onClick={() => setKeep(new Set([...keep, r.key]))}>Keep both</button></span>}
                  {there && <button type="button" className="mt-0.5 block font-semibold text-slate-500 hover:underline" onClick={() => setKeep(new Set([...keep, r.key]))}>Add anyway</button>}
                </td>
                <td><button type="button" aria-label={`Remove ${r.name || 'this row'}`} onClick={() => drop(r.key)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-white/10"><Trash2 size={15} /></button></td>
              </tr>);
          })}</tbody>
        </table>
        {shown.length === 0 && <p className="px-5 py-8 text-center text-sm text-slate-500">No rows yet.</p>}
        {shown.length > PAGE && <div className="flex items-center justify-between px-5 py-3 text-sm text-slate-500"><span>{page * PAGE + 1}–{Math.min(shown.length, (page + 1) * PAGE)} of {shown.length.toLocaleString()}</span><span className="flex gap-2"><Button type="button" size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button><Button type="button" size="sm" variant="secondary" disabled={(page + 1) * PAGE >= shown.length} onClick={() => setPage(page + 1)}>Next</Button></span></div>}
      </div>

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2"><Button type="button" variant="ghost" onClick={() => { setStep(sheet ? 'columns' : 'add'); setError(null); }} disabled={!!busy}>Back</Button><Button type="button" variant="secondary" onClick={addRow} disabled={!!busy}><Plus size={16} />Add a row</Button></div>
        <div className="flex items-center gap-3">
          {busy && <span className="flex items-center gap-2 text-sm text-slate-500" role="status"><Loader2 size={15} className="animate-spin" />{busy}</span>}
          <Button type="button" onClick={() => void create()} disabled={!!busy || ready === 0}>{blocking ? `Create ${plural(ready, 'pass', 'passes')} and leave ${blocking.toLocaleString()} out` : `Create ${plural(ready, 'pass', 'passes')}`}</Button>
        </div>
      </div>
    </div>
  );
}
