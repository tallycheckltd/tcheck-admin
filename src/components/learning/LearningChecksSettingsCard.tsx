import { useEffect, useMemo, useState } from 'react';
import { clsx } from 'clsx';
import { AlertTriangle, CheckCircle2, ChevronDown, Download, FileDown, FlaskConical, Lightbulb, Lock, Play, Plus, Trash2, Upload, XCircle } from 'lucide-react';
import { GlassCard } from '../ui/GlassCard';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { downloadCsv } from '../../lib/csv';
import {
  learningApi, validateLearningSettings,
  type AssessmentItem, type LearningCheckSettings, type MarkItem, type MarksApplied, type MarksDryRun, type Result, type Topic, type UnitSetting,
} from '../../lib/learningChecks';
import { LcSwitch, LearningSettingsForm } from './LearningSettingsForm';
import { lcInput, lcMuted, lcSectionTitle } from './styles';

/**
 * School Admin → Settings → "Learning checks" (under the TALI switches). Shown only when the
 * platform switched Learning checks on for the school (and TALI is on). Four parts: the school's
 * settings, the units (on/off, topics, impact study), "Import marks" (check first, then apply —
 * the Institution Setup flow) and "Research export".
 * Server: GET/PUT /learning-checks/settings, GET /learning-checks/units, PUT /learning-checks/units/:courseId,
 * POST /learning-checks/study/:courseId/start, POST /learning-checks/marks/dry-run|apply,
 * PUT /learning-checks/items/:itemId, GET /learning-checks/export.
 */

type Part = 'settings' | 'units' | 'marks' | 'marking' | 'export';

function Section({ id, title, open, onToggle, children, note }: { id: Part; title: string; open: boolean; onToggle: () => void; children: React.ReactNode; note?: string }) {
  return (
    <div className="border-t border-gray-100 dark:border-white/5">
      <button type="button" aria-expanded={open} aria-controls={`lc-${id}`} onClick={onToggle} className="w-full flex items-center justify-between gap-3 py-3 text-left cursor-pointer">
        <span className={lcSectionTitle}>{title}</span>
        <span className="flex items-center gap-2">{note && !open && <span className={clsx('text-xs', lcMuted)}>{note}</span>}<ChevronDown size={16} className={clsx('text-gray-400 transition-transform', open && 'rotate-180')} /></span>
      </button>
      {open && <div id={`lc-${id}`} className="pb-4">{children}</div>}
    </div>
  );
}

export default function LearningChecksSettingsCard() {
  const [open, setOpen] = useState<Part | null>('settings');
  const toggle = (p: Part) => setOpen((o) => (o === p ? null : p));
  return (
    <GlassCard>
      <div className="flex items-center gap-3 mb-1">
        <Lightbulb size={20} className="text-amber-500" />
        <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Learning checks</h2>
      </div>
      <p className={clsx('text-xs mb-2', lcMuted)}>A short check 2–4 days after class (one typed answer, one tap, and an "apply it" question), drafted by TALI from the session's slides and approved by the lecturer. Students see Right, Partly or Not yet and the slide to revisit; the full answer opens when the check closes. Never a mark.</p>
      <Section id="settings" title="Settings" open={open === 'settings'} onToggle={() => toggle('settings')}><SettingsPart /></Section>
      <Section id="units" title="Units" open={open === 'units'} onToggle={() => toggle('units')}><UnitsPart /></Section>
      <Section id="marks" title="Import marks" open={open === 'marks'} onToggle={() => toggle('marks')} note="CAT and exam marks (CSV)"><MarksPart /></Section>
      <Section id="marking" title="TALI marking check" open={open === 'marking'} onToggle={() => toggle('marking')} note="Mark typed answers blind"><MarkingCheckPart /></Section>
      <Section id="export" title="Research export" open={open === 'export'} onToggle={() => toggle('export')}><ExportPart /></Section>
    </GlassCard>
  );
}

// ── the marking check (TALI vs lecturer, blind) ─────────────────────────────────────────────

function MarkingCheckPart() {
  const [units, setUnits] = useState<UnitSetting[]>([]);
  const [courseId, setCourseId] = useState('');
  const [items, setItems] = useState<MarkItem[] | null>(null);
  const [i, setI] = useState(0);
  const [done, setDone] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => { learningApi.units().then((u) => setUnits(u.filter((x) => x.enabled))).catch(() => setUnits([])); }, []);
  const load = (id: string) => { setCourseId(id); setItems(null); setI(0); setDone(0); if (id) learningApi.markingSample(id).then((r) => setItems(r.items)).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load answers')); };
  const mark = async (r: Result) => {
    const it = items?.[i]; if (!it) return;
    try { await learningApi.override(it.responseId, it.questionId, r, true); setDone(done + 1); setI(i + 1); } catch (e) { setError(e instanceof Error ? e.message : 'Could not save'); }
  };
  const it = items?.[i];
  return (
    <div className="space-y-3">
      <p className={clsx('text-xs', lcMuted)}>Mark typed answers TALI has already sorted, without seeing TALI's result. The report "TALI marking check" then shows how often you agree. Aim for about 200 per unit over the term; your mark replaces TALI's for that student.</p>
      <select aria-label="Unit for the marking check" className={lcInput} value={courseId} onChange={(e) => load(e.target.value)}>
        <option value="">Choose a unit…</option>
        {units.map((u) => <option key={u.courseId} value={u.courseId}>{u.code} {u.name}</option>)}
      </select>
      {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
      {items && !it && <p className={clsx('text-sm', lcMuted)}>{done ? `Thank you: ${done} marked.` : 'No typed answers to mark yet for this unit.'}</p>}
      {it && (
        <div className="rounded-xl border border-gray-100 dark:border-white/10 p-3 space-y-2">
          <p className={clsx('text-xs', lcMuted)}>{i + 1} of {items!.length}</p>
          <p className="text-sm font-medium text-slate-950 dark:text-white">{it.prompt}</p>
          <p className="text-sm rounded-lg bg-gray-50 dark:bg-white/5 px-3 py-2 text-slate-800 dark:text-slate-200 whitespace-pre-line">{it.answer}</p>
          <details className="text-xs"><summary className={clsx('cursor-pointer', lcMuted)}>Model answer and key points</summary><p className="mt-1 text-slate-800 dark:text-slate-200">{it.modelAnswer}</p><ul className="list-disc pl-4 mt-1">{it.keyPoints.map((k) => <li key={k}>{k}</li>)}</ul></details>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => void mark('RIGHT')}>✅ Right</Button>
            <Button size="sm" variant="secondary" onClick={() => void mark('PARTLY')}>🌓 Partly</Button>
            <Button size="sm" variant="secondary" onClick={() => void mark('MISSED')}>💡 Not yet</Button>
            <Button size="sm" variant="ghost" onClick={() => setI(i + 1)}>Skip</Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── settings ──────────────────────────────────────────────────────────────────────────────

function SettingsPart() {
  const [value, setValue] = useState<LearningCheckSettings | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { learningApi.getSettings().then(setValue).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load the settings')); }, []);
  if (error && !value) return <p role="alert" className="text-sm text-rose-600">{error}</p>;
  if (!value) return <p className={clsx('text-sm', lcMuted)}>Loading…</p>;
  const problems = validateLearningSettings(value);
  const save = async () => {
    setBusy(true); setMsg(''); setError('');
    try { await learningApi.putSettings(value); setMsg('Saved.'); } catch (e) { setError(e instanceof Error ? e.message : 'Could not save'); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-3">
      <LearningSettingsForm value={value} onChange={(v) => { setValue(v); setMsg(''); }} />
      {problems.map((p) => <p key={p} role="alert" className="text-xs text-rose-600 dark:text-rose-400">{p}</p>)}
      <div className="flex items-center gap-3">
        <Button size="sm" disabled={busy || problems.length > 0} onClick={() => void save()}>{busy ? 'Saving…' : 'Save settings'}</Button>
        {msg && <p role="status" className={clsx('text-xs', lcMuted)}>{msg}</p>}
        {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
      </div>
    </div>
  );
}

// ── units ─────────────────────────────────────────────────────────────────────────────────

const newTopicId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function UnitsPart() {
  const [units, setUnits] = useState<UnitSetting[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const load = () => learningApi.units().then(setUnits).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load the units'));
  useEffect(() => { void load(); }, []);
  const shown = useMemo(() => (units ?? []).filter((u) => !search.trim() || `${u.code} ${u.name}`.toLowerCase().includes(search.trim().toLowerCase())), [units, search]);
  if (error && !units) return <p role="alert" className="text-sm text-rose-600">{error}</p>;
  if (!units) return <p className={clsx('text-sm', lcMuted)}>Loading…</p>;

  const patch = async (u: UnitSetting, body: Parameters<typeof learningApi.putUnit>[1]) => {
    setError('');
    const before = units;
    setUnits(units.map((x) => (x.courseId === u.courseId ? { ...x, ...body } : x)));
    try { await learningApi.putUnit(u.courseId, body); } catch (e) { setUnits(before); setError(e instanceof Error ? e.message : 'Could not save'); }
  };
  const on = units.filter((u) => u.enabled).length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={clsx('text-xs', lcMuted)}>{on} of {units.length} units have Learning checks on. Slides are picked up from eLearning after each class (or the lecturer adds them).</p>
        {units.length > 0 && on < units.length && <Button size="sm" variant="secondary" onClick={() => { setError(''); learningApi.setUnits(shown.map((u) => u.courseId), true).then(setUnits).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not switch them on')); }}>Turn on {search.trim() ? 'these' : 'all'} ({shown.filter((u) => !u.enabled).length})</Button>}
      </div>
      {units.length > 8 && <input aria-label="Search units" placeholder="Search units" className={clsx(lcInput, 'w-full')} value={search} onChange={(e) => setSearch(e.target.value)} />}
      {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
      <ul className="divide-y divide-gray-100 dark:divide-white/5 rounded-xl border border-gray-100 dark:border-white/5">
        {shown.map((u) => (
          <li key={u.courseId} className="px-3 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-950 dark:text-white truncate">{u.code} <span className={clsx('font-normal', lcMuted)}>{u.name}</span></p>
                <p className={clsx('text-xs flex flex-wrap gap-x-2', lcMuted)}>
                  <span>{u.topics.length} topic{u.topics.length === 1 ? '' : 's'}</span>
                  {u.impactStudy && <span className="inline-flex items-center gap-1"><FlaskConical size={11} /> impact study{u.studyStartedAt ? ' running' : ''}</span>}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button type="button" onClick={() => setEditing(editing === u.courseId ? null : u.courseId)} className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer">{editing === u.courseId ? 'Close' : 'Topics & study'}</button>
                <LcSwitch on={u.enabled} label={`Learning checks for ${u.code}`} onChange={(v) => void patch(u, { enabled: v })} />
              </div>
            </div>
            {editing === u.courseId && <UnitEditor unit={u} onSaved={load} />}
          </li>
        ))}
        {!shown.length && <li className={clsx('px-3 py-4 text-sm text-center', lcMuted)}>{units.length ? 'No units match that search.' : 'No units yet.'}</li>}
      </ul>
    </div>
  );
}

function UnitEditor({ unit, onSaved }: { unit: UnitSetting; onSaved: () => void }) {
  const [topics, setTopics] = useState<Topic[]>(unit.topics);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [confirmStudy, setConfirmStudy] = useState(false);
  const locked = !!unit.studyStartedAt;
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true); setMsg('');
    try { await fn(); setMsg(ok); onSaved(); } catch (e) { setMsg(e instanceof Error ? e.message : 'Could not save'); } finally { setBusy(false); }
  };
  const clean = topics.map((t) => ({ ...t, title: t.title.trim() })).filter((t) => t.title);
  return (
    <div className="mt-3 space-y-3 rounded-xl bg-gray-50 dark:bg-white/5 p-3">
      <div className="space-y-2">
        <p className="text-xs font-medium text-slate-950 dark:text-white">Topics</p>
        <p className={clsx('text-xs', lcMuted)}>Questions, marks and reports are grouped by topic.{locked ? ' The impact study is running, so topics are locked.' : ''}</p>
        {topics.map((t, i) => (
          <div key={t.id} className="flex items-center gap-2">
            <input aria-label={`Topic ${i + 1}`} disabled={locked} className={clsx(lcInput, 'flex-1')} value={t.title} onChange={(e) => setTopics(topics.map((x) => (x.id === t.id ? { ...x, title: e.target.value } : x)))} />
            {!locked && <button type="button" aria-label={`Remove topic ${i + 1}`} onClick={() => setTopics(topics.filter((x) => x.id !== t.id))} className="p-2 rounded-lg text-slate-500 hover:bg-gray-100 dark:hover:bg-white/10 cursor-pointer"><Trash2 size={14} /></button>}
          </div>
        ))}
        {!locked && (
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setTopics([...topics, { id: newTopicId(), title: '' }])} className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"><Plus size={13} /> Add a topic</button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(() => learningApi.putUnit(unit.courseId, { topics: clean }), 'Topics saved.')}>Save topics</Button>
          </div>
        )}
      </div>
      <div className="border-t border-gray-200/70 dark:border-white/10 pt-3 space-y-2">
        <p className="text-xs font-medium text-slate-950 dark:text-white flex items-center gap-1.5"><FlaskConical size={13} /> Impact study</p>
        <p className={clsx('text-xs', lcMuted)}>Optional. Each student gets checks on a random half of the topics, so you can compare CAT and exam marks on topics with and without checks. Once started it can't be changed.</p>
        {locked ? (
          <p className="text-xs inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400"><Lock size={12} /> Started {new Date(unit.studyStartedAt!).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
        ) : confirmStudy ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-amber-800 dark:text-amber-300">Start the study for {unit.code}? Topics lock and every enrolled student is assigned now.</span>
            <Button size="sm" disabled={busy || clean.length < 2} onClick={() => void run(() => learningApi.startStudy(unit.courseId), 'Impact study started.')}>Start</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmStudy(false)}>Cancel</Button>
          </div>
        ) : (
          <Button size="sm" variant="secondary" disabled={busy || unit.topics.length < 2} onClick={() => setConfirmStudy(true)}>Start impact study…</Button>
        )}
        {!locked && unit.topics.length < 2 && <p className={clsx('text-xs', lcMuted)}>Save at least two topics first.</p>}
      </div>
      {msg && <p role="status" className={clsx('text-xs', lcMuted)}>{msg}</p>}
    </div>
  );
}

// ── import marks ──────────────────────────────────────────────────────────────────────────

const GENERIC_HEADERS = ['student_id', 'email', 'item', 'kind', 'date', 'max', 'marks', 'topic'];
type MarksState = { phase: 'checked'; run: MarksDryRun } | { phase: 'applied'; run: MarksApplied };

function MarksPart() {
  const [units, setUnits] = useState<UnitSetting[]>([]);
  const [courseId, setCourseId] = useState('');
  const [file, setFile] = useState<{ name: string; content: string } | null>(null);
  const [state, setState] = useState<MarksState | null>(null);
  const [items, setItems] = useState<AssessmentItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { learningApi.units().then(setUnits).catch(() => setUnits([])); }, []);
  useEffect(() => {
    if (!courseId) { setItems([]); return; }
    learningApi.items(courseId).then(setItems).catch(() => setItems([]));
  }, [courseId, state?.phase]);

  const unit = units.find((u) => u.courseId === courseId);
  const pick = async (f: File | undefined) => { setState(null); setError(''); setFile(f ? { name: f.name, content: await f.text() } : null); };
  const go = async (fn: () => Promise<MarksState>) => {
    setBusy(true); setError('');
    try { setState(await fn()); } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong'); } finally { setBusy(false); }
  };
  // With a unit chosen: every enrolled student, ready to fill (one row per student per exam/CAT question).
  const template = () => (courseId
    ? learningApi.marksTemplate(courseId).then((t) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv' })); a.download = `marks-${unit?.code ?? 'unit'}.csv`; a.click(); }).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not make the template'))
    : downloadCsv('marks.csv', GENERIC_HEADERS, [['BIT/0001/24', 'student@school.ac.ke', 'CAT 1 Q3', 'CAT', '2027-02-14', 10, 7, 'Normalisation']]));
  const counts = state?.run.counts;
  const problems = state?.phase === 'checked'
    ? state.run.rows.filter((r) => r.action === 'ERROR' || r.message).map((r) => ({ row: r.row, text: r.message ?? '', error: r.action === 'ERROR' }))
    : state?.phase === 'applied' ? state.run.errors.map((r) => ({ row: r.row, text: r.message ?? 'Skipped', error: true })) : [];

  return (
    <div className="space-y-3">
      <p className={clsx('text-xs', lcMuted)}>One unit at a time. Upload the Canvas Gradebook export as it is, or a CSV with the columns <code className="text-[11px]">{GENERIC_HEADERS.join(',')}</code>. Students are matched on student ID or email. One row per student per <span className="font-medium">question</span> (e.g. "CAT 1 Q3"), so each can carry its topic. A CAT or exam needs its date; for a student who didn't sit it, write ABSENT (or EXEMPT). Nothing is saved until you apply.</p>
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Unit for the marks" className={lcInput} value={courseId} onChange={(e) => { setCourseId(e.target.value); setState(null); }}>
          <option value="">Choose a unit…</option>
          {units.map((u) => <option key={u.courseId} value={u.courseId}>{u.code} {u.name}</option>)}
        </select>
        <input aria-label="Upload marks CSV" type="file" accept=".csv,text/csv" onChange={(e) => void pick(e.target.files?.[0])} className="text-xs" />
        <button type="button" onClick={template} className="text-xs text-blue-600 dark:text-blue-400 inline-flex items-center gap-1 cursor-pointer"><FileDown size={12} /> marks.csv template</button>
      </div>
      <Button size="sm" disabled={busy || !file || !courseId} onClick={() => void go(async () => ({ phase: 'checked', run: await learningApi.marksDryRun(courseId, file!.content) }))}>
        <Upload size={14} className="mr-1.5" />{busy && !state ? 'Checking…' : 'Check file'}
      </Button>
      {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}

      {state && counts && (
        <div className="space-y-3" data-testid="marks-run">
          <div className="flex flex-wrap items-center gap-2">
            <Badge color={state.phase === 'applied' ? 'green' : 'blue'}>{state.phase === 'applied' ? 'Applied' : 'Checked — nothing written yet'}</Badge>
            <span className={clsx('text-xs', lcMuted)}>{state.run.format === 'canvas' ? 'Canvas Gradebook export' : 'Generic CSV'}</span>
            {counts.error > 0 && <span className="text-xs text-rose-600">{counts.error} row{counts.error === 1 ? '' : 's'} with errors {state.phase === 'applied' ? 'were' : 'will be'} skipped</span>}
          </div>
          <table className="w-full text-sm">
            <thead><tr className={clsx('text-left text-xs', lcMuted)}><th className="py-1.5 font-medium">New</th><th className="font-medium">Updated</th><th className="font-medium">Unchanged</th><th className="font-medium">Errors</th><th className="font-medium">Rows</th></tr></thead>
            <tbody><tr className="tabular-nums text-slate-950 dark:text-white"><td className="py-1.5">{counts.create}</td><td>{counts.update}</td><td>{counts.unchanged}</td><td className={counts.error ? 'text-rose-600 font-semibold' : ''}>{counts.error}</td><td>{counts.total}</td></tr></tbody>
          </table>
          {state.phase === 'checked' && state.run.items.length > 0 && <p className={clsx('text-xs', lcMuted)}>Items: {state.run.items.join(', ')}</p>}
          {problems.length > 0 && (
            <div className="max-h-48 overflow-y-auto space-y-1 rounded-xl border border-gray-100 dark:border-white/5 p-3">
              {problems.slice(0, 200).map((p) => (
                <p key={`${p.row}-${p.text}`} className={clsx('text-xs flex gap-1', p.error ? 'text-rose-600' : 'text-amber-600')}>
                  {p.error ? <XCircle size={12} className="mt-0.5 shrink-0" /> : <AlertTriangle size={12} className="mt-0.5 shrink-0" />} Line {p.row}: {p.text}
                </p>
              ))}
            </div>
          )}
          {state.phase === 'checked' && (
            <div className="flex gap-2">
              <Button size="sm" disabled={busy || counts.total === counts.error} onClick={() => void go(async () => ({ phase: 'applied', run: await learningApi.marksApply(courseId, file!.content) }))}><Play size={14} className="mr-1" />{busy ? 'Applying…' : 'Apply'}</Button>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => setState(null)}>Discard</Button>
            </div>
          )}
          {state.phase === 'applied' && <p className="text-sm text-emerald-600 flex items-center gap-1"><CheckCircle2 size={14} /> Marks saved. Give each item a topic below so marks line up with checks.</p>}
        </div>
      )}

      {courseId && items.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-950 dark:text-white">{unit?.code} assessment items</p>
          <ul className="divide-y divide-gray-100 dark:divide-white/5 rounded-xl border border-gray-100 dark:border-white/5">
            {items.map((it) => (
              <li key={it.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-950 dark:text-white">
                <span>{it.name} <span className={clsx('text-xs', lcMuted)}>{it.kind} · out of {it.maxMarks} · {it.marks} marks</span></span>
                {(unit?.topics.length ?? 0) > 0 ? (
                  <select aria-label={`Topic for ${it.name}`} className={clsx(lcInput, 'py-1')} defaultValue={it.topicId ?? ''}
                    onChange={(e) => void learningApi.putItemTopic(it.id, e.target.value || null).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not save the topic'))}>
                    <option value="">No topic</option>
                    {unit!.topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                  </select>
                ) : <span className={clsx('text-xs', lcMuted)}>Add topics to the unit to tag items</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── research export ───────────────────────────────────────────────────────────────────────

function ExportPart() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const go = async () => {
    setBusy(true); setMsg('');
    try {
      const text = await learningApi.exportCsv();
      const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a');
      a.href = url; a.download = `learning-checks-research-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
      URL.revokeObjectURL(url);
      setMsg('Downloaded. This export is recorded in the audit log.');
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Could not export'); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-2">
      <p className={clsx('text-xs', lcMuted)}>One CSV for research: attendance per session, checks offered, answers (time, result, confidence, version, channel, face check, how it was sorted, corrections), marks per item and study group. Only students who agreed to research are included, under coded IDs (no names, emails or student numbers).</p>
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => void go()}><Download size={14} className="mr-1.5" />{busy ? 'Preparing…' : 'Download research export'}</Button>
      {msg && <p role="status" className={clsx('text-xs', lcMuted)}>{msg}</p>}
    </div>
  );
}
