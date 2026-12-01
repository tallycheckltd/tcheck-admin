import { useCallback, useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { AlertTriangle, Check, CheckCircle2, FileUp, Lightbulb, Loader2, MessageCircleQuestion, Pencil, RefreshCw, SkipForward } from 'lucide-react';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import {
  learningApi, recapBullets, slideFileProblem, typedAnswersOf, SLIDE_TYPES,
  type AnswerKey, type CheckStatus, type ClassSummary, type Question, type RecapBullet, type Result, type ReviewCheck, type SlidesResult, type TypedAnswer,
} from '../../lib/learningChecks';
import { LcSwitch } from './LearningSettingsForm';
import { ResultBadge } from './ResultBadge';
import { lcInput, lcMuted, lcSectionTitle } from './styles';

/**
 * Lecturer (web) — the "Learning check" section on a class's attendance page: upload the session's
 * slides (or paste the text), review what TALI drafted (edit, approve or skip), "Always wait for
 * me" for the unit, when it auto-sends, the class summary, the top confusion from check-out, "TALI
 * got this wrong" on a sorted answer, and the lecturer's note (which leaders see with the numbers).
 * Server: /learning-checks/review, /:checkId (PUT), /:checkId/approve|skip|note, /units/:courseId,
 * /slides, /class/:classId/summary, /responses/:responseId/override.
 */

const STATUS: Record<CheckStatus, { label: string; color: 'blue' | 'green' | 'yellow' | 'gray' | 'purple' }> = {
  DRAFTING: { label: 'TALI is drafting', color: 'blue' },
  AWAITING_APPROVAL: { label: 'Ready to review', color: 'yellow' },
  SCHEDULED: { label: 'Approved', color: 'green' },
  OPEN: { label: 'Open for students', color: 'purple' },
  CLOSED: { label: 'Closed', color: 'gray' },
  SKIPPED: { label: 'Skipped', color: 'gray' },
  FAILED: { label: 'Could not be drafted', color: 'gray' },
};
const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const VERSION = ['A', 'B', 'C', 'D'];

export default function LearningCheckSection({ classId, courseId }: { classId: string; courseId?: string }) {
  const [check, setCheck] = useState<ReviewCheck | null>(null);
  const [summary, setSummary] = useState<ClassSummary | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const list = await learningApi.review();
      setCheck(list.find((c) => c.classId === classId) ?? null);
      setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load the learning check'); }
    // The summary also carries the check-out answers, so it can exist before the check opens.
    try { setSummary(await learningApi.summary(classId)); } catch { setSummary(null); }
    setLoaded(true);
  }, [classId]);
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled) void load(); });
    return () => { cancelled = true; };
  }, [load]);
  // Arriving from the dashboard's "1 check to review" (…#learning-check): this section loads late, so scroll to it.
  useEffect(() => {
    if (loaded && window.location.hash === '#learning-check') document.getElementById('learning-check')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }, [loaded]);

  const unitId = check?.courseId ?? courseId;
  return (
    <section id="learning-check" aria-label="Learning check" className="glass-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-950 dark:text-white flex items-center gap-2"><Lightbulb size={18} className="text-amber-500" /> Learning check</h2>
        {check && <Badge color={STATUS[check.status].color}>{STATUS[check.status].label}</Badge>}
      </div>
      {!loaded && <p className={clsx('text-sm flex items-center gap-2', lcMuted)}><Loader2 size={14} className="animate-spin" /> Loading…</p>}
      {error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}

      {loaded && (
        <>
          <StatusLine check={check} />
          {check?.slides && <p className={clsx('text-xs', lcMuted)}>📎 {check.slides.source === 'LMS' ? 'Slides picked up from eLearning' : 'Slides you added'}{check.slides.fileName ? `: ${check.slides.fileName}` : ''}</p>}
          {check?.canRedraft && check.status === 'FAILED' && <Redraft checkId={check.checkId} onDone={load} />}
          {check?.status === 'AWAITING_APPROVAL' && <Review check={check} onChanged={load} />}
          {unitId && <AlwaysWait key={`${unitId}:${!!check?.alwaysWaitForMe}`} courseId={unitId} initial={!!check?.alwaysWaitForMe} onChanged={load} />}
          {check && ['SCHEDULED', 'OPEN', 'CLOSED', 'SKIPPED'].includes(check.status)
            ? <details className="text-sm"><summary className={clsx('cursor-pointer text-xs', lcMuted)}>Replace this session's slides</summary><div className="mt-2"><Slides classId={classId} hasCheck onDone={load} /></div></details>
            : <Slides classId={classId} hasCheck={!!check && check.status !== 'DRAFTING'} onDone={load} />}
          {summary && <Summary summary={summary} onChanged={load} />}
          {check && (check.status === 'OPEN' || check.status === 'CLOSED') && <TypedAnswers checkId={check.checkId} onChanged={load} />}
          {check && (check.status === 'OPEN' || check.status === 'CLOSED') && <Note key={summary?.lecturerNote ?? check.lecturerNote ?? ''} checkId={check.checkId} initial={summary?.lecturerNote ?? check.lecturerNote ?? ''} />}
        </>
      )}
    </section>
  );
}

function StatusLine({ check }: { check: ReviewCheck | null }) {
  const text = !check ? 'No check for this session yet. Add the session\'s slides below (if your school links eLearning, they are picked up from there after class). Nothing goes to students until you approve it.'
    : check.status === 'DRAFTING' ? 'TALI is drafting questions from this session\'s slides. You will be told when they are ready.'
    : check.status === 'AWAITING_APPROVAL' ? (check.needsTopic ? 'Pick the topic these questions belong to (this unit is in the impact study), then approve.' : check.willAutoSend && check.autoSendAt ? `Auto-sends ${when(check.autoSendAt)} if you don't review it (without the "apply it" question, which needs your OK).` : 'Waiting for you. Nothing is sent until you approve.')
    : check.status === 'SCHEDULED' ? `Approved.${check.opensAt ? ` Opens for students ${when(check.opensAt)}.` : ''}`
    : check.status === 'OPEN' ? `Students are answering.${check.closesAt ? ` Closes ${when(check.closesAt)}.` : ''}`
    : check.status === 'CLOSED' ? 'Closed. You see the results first; leaders see them later, with your note.'
    : check.status === 'SKIPPED' ? 'Skipped. No check went out for this session.'
    : 'TALI could not draft questions from these slides. Try again, upload them again, or paste the slide text.';
  return <p role="status" className={clsx('text-sm', lcMuted)}>{text}</p>;
}

function Redraft({ checkId, onDone }: { checkId: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  return (
    <div className="flex items-center gap-3">
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => { setBusy(true); setMsg(''); learningApi.redraft(checkId).then(() => { setMsg('TALI will draft again in a few minutes.'); onDone(); }).catch((e: unknown) => setMsg(e instanceof Error ? e.message : 'Could not ask for a redraft')).finally(() => setBusy(false)); }}>
        <RefreshCw size={14} className="mr-1.5" />Redraft
      </Button>
      {msg && <p role="status" className={clsx('text-xs', lcMuted)}>{msg}</p>}
    </div>
  );
}

// ── always wait ───────────────────────────────────────────────────────────────────────────

function AlwaysWait({ courseId, initial, onChanged }: { courseId: string; initial: boolean; onChanged: () => void }) {
  const [on, setOn] = useState(initial);
  const [err, setErr] = useState('');
  const change = async (v: boolean) => {
    setOn(v); setErr('');
    try { await learningApi.putUnit(courseId, { alwaysWaitForMe: v }); onChanged(); } catch (e) { setOn(!v); setErr(e instanceof Error ? e.message : 'Could not save'); }
  };
  return (
    <div className="flex items-start justify-between gap-4 rounded-xl bg-gray-50 dark:bg-white/5 px-4 py-3">
      <div>
        <p className="text-sm font-medium text-slate-950 dark:text-white">Always wait for me</p>
        <p className={clsx('text-xs', lcMuted)}>For this unit, never send a check I haven't approved. If I don't review in time, that session's check is skipped.</p>
        {err && <p role="alert" className="text-xs text-rose-600 mt-1">{err}</p>}
      </div>
      <LcSwitch on={on} label="Always wait for me" onChange={(v) => void change(v)} />
    </div>
  );
}

// ── slides ────────────────────────────────────────────────────────────────────────────────

function Slides({ classId, hasCheck, onDone }: { classId: string; hasCheck: boolean; onDone: () => void }) {
  const [mode, setMode] = useState<'file' | 'text'>('file');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [result, setResult] = useState<SlidesResult | null>(null);
  const send = async (fn: () => Promise<SlidesResult>) => {
    setBusy(true); setErr(''); setResult(null);
    try { setResult(await fn()); onDone(); } catch (e) { setErr(e instanceof Error ? e.message : 'Could not send the slides'); } finally { setBusy(false); }
  };
  const pick = (f: File | undefined) => {
    if (!f) return;
    const problem = slideFileProblem(f);
    if (problem) { setErr(problem); setResult(null); return; }
    void send(() => learningApi.uploadSlides(classId, f));
  };
  return (
    <div className="space-y-2">
      <h3 className={lcSectionTitle}>This session's slides</h3>
      <p className={clsx('text-xs', lcMuted)}>{hasCheck ? 'New slides here make TALI draft again if the questions are still waiting for you.' : 'A PDF, PowerPoint or Word file (up to 25 MB), or paste the text. Questions and the recap come only from these slides.'}</p>
      <div role="tablist" aria-label="How to add slides" className="inline-flex rounded-lg bg-gray-100 dark:bg-white/5 p-0.5 text-xs">
        {(['file', 'text'] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={clsx('px-3 py-1 rounded-md cursor-pointer', mode === m ? 'bg-white dark:bg-white/15 shadow-sm font-medium text-slate-950 dark:text-white' : lcMuted)}>{m === 'file' ? 'Upload a file' : 'Paste text'}</button>
        ))}
      </div>
      {mode === 'file' ? (
        <label className={clsx('flex items-center gap-2 text-sm', busy && 'opacity-60')}>
          <FileUp size={16} className="text-blue-500 shrink-0" />
          <input aria-label="Upload slides" type="file" accept={SLIDE_TYPES.join(',')} disabled={busy} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} className="text-xs" />
        </label>
      ) : (
        <div className="space-y-2">
          <textarea aria-label="Slide text" rows={5} className={clsx(lcInput, 'w-full')} placeholder={'## Slide 1: Normalisation\nWhy we normalise…'} value={text} onChange={(e) => setText(e.target.value)} />
          <Button size="sm" variant="secondary" disabled={busy || text.trim().length < 40} onClick={() => void send(() => learningApi.pasteSlides(classId, text.trim()))}>Send slide text</Button>
        </div>
      )}
      {busy && <p className={clsx('text-xs flex items-center gap-1.5', lcMuted)}><Loader2 size={12} className="animate-spin" /> Reading the slides…</p>}
      {err && <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">{err}</p>}
      {result && (
        <div role="status" className="text-xs space-y-1">
          <p className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1"><CheckCircle2 size={13} /> Read {result.slides} slide{result.slides === 1 ? '' : 's'}.</p>
          {result.note && <p className={clsx(result.status === 'TOO_LATE' || result.status === 'UNIT_OFF' ? 'text-amber-700 dark:text-amber-400' : lcMuted)}>{result.note}</p>}
          {result.warnings.map((w) => <p key={w} className="text-amber-700 dark:text-amber-400 flex items-center gap-1"><AlertTriangle size={12} /> {w}</p>)}
        </div>
      )}
    </div>
  );
}

// ── review ────────────────────────────────────────────────────────────────────────────────

function Review({ check, onChanged }: { check: ReviewCheck; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [questions, setQuestions] = useState<Question[]>(check.questions);
  const [key, setKey] = useState<AnswerKey>(check.answerKey ?? {});
  const [recap, setRecap] = useState<RecapBullet[]>(recapBullets(check.recap));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<unknown>, ok: string, after?: () => void) => {
    setBusy(true); setMsg('');
    try { await fn(); setMsg(ok); after?.(); onChanged(); } catch (e) { setMsg(e instanceof Error ? e.message : 'Something went wrong'); } finally { setBusy(false); }
  };
  const cancel = () => { setQuestions(check.questions); setKey(check.answerKey ?? {}); setRecap(recapBullets(check.recap)); setEditing(false); };
  const setVariant = (qi: number, vi: number, fn: (v: Question['variants'][number]) => Question['variants'][number]) =>
    setQuestions(questions.map((q, i) => (i === qi ? { ...q, variants: q.variants.map((v, j) => (j === vi ? fn(v) : v)) } : q)));

  const [topicId, setTopicId] = useState(check.topicId ?? '');
  return (
    <div className="space-y-4">
      {(check.topics?.length ?? 0) > 0 && (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium text-slate-950 dark:text-white">Topic</span>
          <select aria-label="Topic of this session" className={clsx(lcInput, 'py-1', check.needsTopic && !topicId && 'ring-2 ring-amber-400')} value={topicId} disabled={busy}
            onChange={(e) => { const v = e.target.value; setTopicId(v); void run(() => learningApi.edit(check.checkId, { topicId: v || null }), 'Topic saved.'); }}>
            <option value="">{check.needsTopic ? 'Pick a topic…' : 'No topic'}</option>
            {check.topics!.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </label>
      )}
      {questions.map((q, qi) => (
        <article key={q.id} className={clsx('rounded-2xl border p-4 space-y-3', q.apply ? 'border-violet-200 dark:border-violet-500/30' : 'border-gray-100 dark:border-white/10')}>
          <p className="text-sm font-semibold text-slate-950 dark:text-white">Question {qi + 1} <span className={clsx('font-normal', lcMuted)}>{q.topic ? ` · ${q.topic}` : ''}{q.slide != null ? ` · slide ${q.slide}` : ''}</span>
            {qi === 0 && !q.apply && <span className={clsx('ml-2 text-xs font-normal', lcMuted)}>· students type this one</span>}
            {q.apply && <span className="ml-2 rounded-full bg-violet-100 dark:bg-violet-500/20 px-2 py-0.5 text-xs font-medium text-violet-800 dark:text-violet-200">🧩 Apply it · goes out only when you approve</span>}
          </p>
          {q.variants.map((v, vi) => {
            const k = key[v.id] ?? {};
            const right = new Set(k.correctOptionIds ?? []);
            // What students actually see: question 1 is always typed, "apply it" is always a tap.
            const typedOnly = qi === 0 && !q.apply;
            const showTap = !!v.tap && !typedOnly;
            const showTyped = !!v.typed && !q.apply;
            const body = (
              <div className="space-y-2">
                {showTap && v.tap && (
                  <div className="space-y-1.5">
                    {editing ? <textarea aria-label={`Question ${qi + 1} version ${VERSION[vi]} tap question`} rows={2} className={clsx(lcInput, 'w-full')} value={v.tap.prompt} onChange={(e) => setVariant(qi, vi, (x) => ({ ...x, tap: { ...x.tap!, prompt: e.target.value } }))} />
                      : <p className="text-sm text-slate-950 dark:text-white">{v.tap.prompt}</p>}
                    <ul className="space-y-1">
                      {(v.tap.options ?? []).map((o, oi) => (
                        <li key={o.id} className="text-sm flex items-start gap-2">
                          <span className={clsx('mt-0.5 w-4 h-4 rounded-full flex items-center justify-center shrink-0', right.has(o.id) ? 'bg-emerald-500 text-white' : 'border border-gray-300 dark:border-white/20')} aria-label={right.has(o.id) ? 'Correct' : undefined}>{right.has(o.id) && <Check size={11} />}</span>
                          <span className="min-w-0 flex-1">
                            {editing ? <input aria-label={`Question ${qi + 1} version ${VERSION[vi]} option ${oi + 1}`} className={clsx(lcInput, 'w-full py-1')} value={o.text} onChange={(e) => setVariant(qi, vi, (x) => ({ ...x, tap: { ...x.tap!, options: x.tap!.options!.map((y) => (y.id === o.id ? { ...y, text: e.target.value } : y)) } }))} />
                              : <span className="text-slate-800 dark:text-slate-200">{o.text}</span>}
                            {k.optionNotes?.[o.id] && <span className={clsx('block text-xs', lcMuted)}>{k.optionNotes[o.id]}</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {k.correctOrder && <p className={clsx('text-xs', lcMuted)}>Right order: {k.correctOrder.map((id) => v.tap?.options?.find((o) => o.id === id)?.text ?? id).join(' → ')}</p>}
                    {k.blanks && <p className={clsx('text-xs', lcMuted)}>Fills the blank: {[...new Set(k.blanks.flat().map((x) => v.tap?.options?.find((o) => o.id === x)?.text ?? x))].join(' / ')}</p>}
                  </div>
                )}
                {showTyped && v.typed && (
                  <div className="space-y-1">
                    {showTap && <p className={clsx('text-xs', lcMuted)}>Some students type it instead:</p>}
                    {editing ? <textarea aria-label={`Question ${qi + 1} version ${VERSION[vi]} typed question`} rows={2} className={clsx(lcInput, 'w-full')} value={v.typed.prompt} onChange={(e) => setVariant(qi, vi, (x) => ({ ...x, typed: { prompt: e.target.value } }))} />
                      : <p className="text-sm text-slate-950 dark:text-white">{v.typed.prompt}</p>}
                  </div>
                )}
                <div className="space-y-1">
                  <p className={clsx('text-xs', lcMuted)}>Model answer</p>
                  {editing ? <textarea aria-label={`Question ${qi + 1} version ${VERSION[vi]} model answer`} rows={2} className={clsx(lcInput, 'w-full')} value={k.modelAnswer ?? ''} onChange={(e) => setKey({ ...key, [v.id]: { ...k, modelAnswer: e.target.value } })} />
                    : <p className="text-sm text-slate-800 dark:text-slate-200">{k.modelAnswer || k.whyRight || '—'}</p>}
                </div>
                {showTyped && (k.keyPoints?.length ?? 0) > 0 && (
                  <ul className={clsx('text-xs list-disc pl-4 space-y-0.5', lcMuted)}>{k.keyPoints!.map((p) => <li key={p.id}>{p.text}{p.slide != null && <span className="opacity-70"> (slide {p.slide})</span>}</li>)}</ul>
                )}
              </div>
            );
            // Version A open; the other version (same idea, other students) folded away unless editing.
            return vi === 0 || editing ? (
              <div key={v.id} className="rounded-xl bg-gray-50 dark:bg-white/5 p-3 space-y-2">
                <p className={clsx('text-[11px] font-semibold uppercase tracking-wide', lcMuted)}>Version {VERSION[vi] ?? vi + 1}</p>
                {body}
              </div>
            ) : (
              <details key={v.id} className="rounded-xl bg-gray-50 dark:bg-white/5 p-3">
                <summary className={clsx('cursor-pointer text-[11px] font-semibold uppercase tracking-wide', lcMuted)}>Version {VERSION[vi] ?? vi + 1} · same idea, worded differently for other students</summary>
                <div className="mt-2">{body}</div>
              </details>
            );
          })}
        </article>
      ))}

      {recap.length > 0 && (
        <article className="rounded-2xl border border-gray-100 dark:border-white/10 p-4 space-y-2">
          <p className="text-sm font-semibold text-slate-950 dark:text-white">Recap <span className={clsx('font-normal', lcMuted)}>· sent to students who missed the class</span></p>
          <ul className="space-y-1.5">
            {recap.map((b, i) => (
              <li key={i} className="text-sm text-slate-800 dark:text-slate-200 flex gap-2">
                <span aria-hidden className={lcMuted}>•</span>
                {editing ? <input aria-label={`Recap point ${i + 1}`} className={clsx(lcInput, 'w-full py-1')} value={b.text} onChange={(e) => setRecap(recap.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
                  : <span>{b.text}{b.slide ? <span className={clsx('text-xs', lcMuted)}> (slide {b.slide})</span> : null}</span>}
              </li>
            ))}
          </ul>
        </article>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {editing ? (
          <>
            <Button size="sm" disabled={busy} onClick={() => void run(() => learningApi.edit(check.checkId, { questions, answerKey: key, recap: recap.map((b) => ({ text: b.text.trim(), slide: b.slide ?? null })).filter((b) => b.text) }), 'Changes saved.', () => setEditing(false))}>Save changes</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={cancel}>Cancel</Button>
          </>
        ) : (
          <>
            <Button size="sm" disabled={busy || (!!check.needsTopic && !topicId)} onClick={() => void run(() => learningApi.approve(check.checkId), 'Approved.')}><CheckCircle2 size={14} className="mr-1.5" />Approve all</Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => setEditing(true)}><Pencil size={14} className="mr-1.5" />Edit</Button>
            {check.canRedraft && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => learningApi.redraft(check.checkId), 'TALI will draft again in a few minutes.')}><RefreshCw size={14} className="mr-1.5" />Redraft</Button>}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => learningApi.skip(check.checkId), 'Skipped.')}><SkipForward size={14} className="mr-1.5" />Skip this session</Button>
          </>
        )}
        {msg && <p role="status" className={clsx('text-xs', lcMuted)}>{msg}</p>}
      </div>
    </div>
  );
}

// ── summary ───────────────────────────────────────────────────────────────────────────────

function Summary({ summary: s }: { summary: ClassSummary; onChanged: () => void }) {
  const any = s.n.answered > 0;
  return (
    <div className="space-y-4">
      {(s.topConfusion.length > 0 || s.reflections.count > 0) && (
        <div className="rounded-xl bg-amber-50/70 dark:bg-amber-500/10 px-4 py-3 space-y-1.5">
          <p className="text-sm font-semibold text-slate-950 dark:text-white flex items-center gap-1.5"><MessageCircleQuestion size={15} className="text-amber-600" /> Top confusion from this class</p>
          {s.topConfusion.length > 0
            ? <ul className="text-sm text-slate-800 dark:text-slate-200 list-disc pl-5 space-y-0.5">{s.topConfusion.map((t) => <li key={t}>{t}</li>)}</ul>
            : <p className={clsx('text-sm', lcMuted)}>Nothing stood out.</p>}
          <p className={clsx('text-xs', lcMuted)}>From {s.reflections.count} anonymous check-out answer{s.reflections.count === 1 ? '' : 's'}.</p>
        </div>
      )}

      {(s.n.offered > 0 || any) && (
        <div className="space-y-2">
          <h3 className={lcSectionTitle}>Class summary</h3>
          <p className={clsx('text-sm', lcMuted)}><span className="font-semibold text-slate-950 dark:text-white tabular-nums">{s.n.answered}</span> of <span className="tabular-nums">{s.n.offered}</span> students answered <span className="text-xs">(app {s.n.app}, web {s.n.web})</span></p>
          {s.topics.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-white/5">
              <table className="w-full text-sm">
                <thead><tr className={clsx('text-left text-xs', lcMuted)}><th className="py-2 px-3 font-medium">Question</th><th className="px-3 font-medium text-right">Right</th><th className="px-3 font-medium text-right">Partly</th><th className="px-3 font-medium text-right">Not yet</th><th className="px-3 font-medium text-right">Typed right</th><th className="px-3 font-medium text-right">How sure (1–5)</th><th className="px-3 font-medium text-right">Sure but wrong</th></tr></thead>
                <tbody className="divide-y divide-gray-100 dark:divide-white/5 text-slate-950 dark:text-white">
                  {s.topics.map((t) => (
                    <tr key={t.questionId ?? t.topic}>
                      <td className="py-2 px-3">{t.apply && <span aria-label="Apply it">🧩 </span>}{t.topic}</td>
                      <td className="px-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400">{t.covered}</td>
                      <td className="px-3 text-right tabular-nums text-amber-700 dark:text-amber-400">{t.partly}</td>
                      <td className="px-3 text-right tabular-nums">{t.missed}</td>
                      <td className="px-3 text-right tabular-nums">{t.typed?.n ? `${t.typed.right}/${t.typed.n}` : '—'}</td>
                      <td className="px-3 text-right tabular-nums">{t.confidence === null ? '—' : t.confidence.toFixed(1)}</td>
                      <td className={clsx('px-3 text-right tabular-nums', t.confidentWrong > 0 && 'font-semibold')}>{t.confidentWrong}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {s.attendedVsAbsent && (
            <p className={clsx('text-xs', lcMuted)}>
              In class: {s.attendedVsAbsent.attended.answered} answered{s.attendedVsAbsent.attended.coveredPercent !== null ? `, ${s.attendedVsAbsent.attended.coveredPercent}% of answers right` : ''}.
              {' '}Missed the class (read the recap first): {s.attendedVsAbsent.absent.answered} answered{s.attendedVsAbsent.absent.coveredPercent !== null ? `, ${s.attendedVsAbsent.absent.coveredPercent}% right` : ''} (not in the table).
            </p>
          )}
          <p className={clsx('text-xs', lcMuted)}>Students who were in class, first attempts, 2–4 days after the class. "Sure but wrong" is a missed answer given as sure or certain: a misconception worth opening the next class with. Answers are unsupervised{s.overTime ? `; ${s.overTime} took more than twice their time` : ''}{s.medianSeconds ? `; typical time per question ${s.medianSeconds}s` : ''}.</p>
          {(s.toMark ?? 0) > 0 && <p className="text-xs font-medium text-amber-700 dark:text-amber-400">📝 {s.toMark} typed answer{s.toMark === 1 ? '' : 's'} to mark below.</p>}
        </div>
      )}

    </div>
  );
}

function TypedAnswers({ checkId, onChanged }: { checkId: string; onChanged: () => void }) {
  const [answers, setAnswers] = useState<TypedAnswer[]>([]);
  const [fixing, setFixing] = useState<string | null>(null);
  const reload = useCallback(() => learningApi.responses(checkId).then((r) => setAnswers(typedAnswersOf(r))).catch(() => setAnswers([])), [checkId]);
  useEffect(() => { void reload(); }, [reload]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fix = async (a: TypedAnswer, result: Result) => {
    setBusy(true); setErr('');
    try { await learningApi.override(a.responseId, a.questionId, result); setFixing(null); await reload(); onChanged(); } catch (e) { setErr(e instanceof Error ? e.message : 'Could not save the correction'); } finally { setBusy(false); }
  };
  if (!answers.length) return null;
  return (
    <div className="space-y-2">
      <h3 className={lcSectionTitle}>Typed answers {answers.some((a) => !a.result) && <span className="ml-1 rounded-full bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 text-xs text-amber-800 dark:text-amber-200">📝 {answers.filter((a) => !a.result).length} to mark</span>}</h3>
      <p className={clsx('text-xs', lcMuted)}>Mark any TALI couldn't sort, and correct any it sorted wrongly. The student's result changes and we measure how often TALI is right.</p>
      {err && <p role="alert" className="text-xs text-rose-600">{err}</p>}
      <ul className="divide-y divide-gray-100 dark:divide-white/5 rounded-xl border border-gray-100 dark:border-white/5">
        {answers.map((a) => {
          const id = `${a.responseId}:${a.questionId}`;
          return (
            <li key={id} className="px-3 py-2.5 space-y-1.5">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line min-w-0">{a.answer}</p>
                <ResultBadge result={a.result} className="shrink-0" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={clsx('text-xs', lcMuted)}>{a.student}{a.overridden ? ' · marked by you' : a.gradedBy === 'FALLBACK' ? ' · waiting for you to mark' : ''}</span>
                {fixing === id ? (
                  <span className="flex flex-wrap items-center gap-1.5">
                    {(['RIGHT', 'PARTLY', 'MISSED'] as Result[]).filter((r) => r !== a.result).map((r) => (
                      <Button key={r} size="sm" variant="secondary" disabled={busy} onClick={() => void fix(a, r)}>{r === 'RIGHT' ? '✅ Right' : r === 'PARTLY' ? '🌓 Partly' : '💡 Not yet'}</Button>
                    ))}
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => setFixing(null)}>Cancel</Button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setFixing(id)} className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer">{a.result ? 'TALI got this wrong' : 'Mark it'}</button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ── note ──────────────────────────────────────────────────────────────────────────────────

function Note({ checkId, initial }: { checkId: string; initial: string }) {
  const [note, setNote] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const save = async () => {
    setBusy(true); setMsg('');
    try { await learningApi.note(checkId, note.trim()); setMsg('Note saved.'); } catch (e) { setMsg(e instanceof Error ? e.message : 'Could not save the note'); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-2">
      <h3 className={lcSectionTitle}>Your note</h3>
      <p className={clsx('text-xs', lcMuted)}>Appears next to these numbers when leaders see them (e.g. "half the class was at a field trip").</p>
      <textarea aria-label="Your note" rows={2} maxLength={500} className={clsx(lcInput, 'w-full')} value={note} onChange={(e) => { setNote(e.target.value); setMsg(''); }} />
      <div className="flex items-center gap-3">
        <Button size="sm" variant="secondary" disabled={busy || note.trim() === initial.trim()} onClick={() => void save()}>Save note</Button>
        {msg && <p role="status" className={clsx('text-xs', lcMuted)}>{msg}</p>}
      </div>
    </div>
  );
}
