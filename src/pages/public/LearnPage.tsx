import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { AlertTriangle, ArrowDown, ArrowUp, HeartHandshake, Loader2 } from 'lucide-react';
import {
  clock, CONFIDENCE, logoUrl, minutesWords, publicLearnApi, recapBullets, RESULT_EMOJI, RESULT_WORD,
  type Answer, type AnswerResult, type CheckQuestion, type Confidence, type PublicLearn, type RecapBullet,
} from '../../lib/learningChecks';
import { RESULT_TONE } from '../../components/learning/styles';

/**
 * Learning checks — the no-phone page (/learn/:webToken), the link in the email to students who
 * don't use the app. No sign-in: the random token is the only credential. Mobile-first and light
 * (its own chunk): intro → question (gentle timer) → how sure (1–5 slider) → result → … → done.
 * A student who missed the class sees the recap only AFTER answering. While the check is open a
 * missed answer gets a hint and the slide; the full answer opens when the check closes.
 * Server: GET /public/learn/:webToken, POST …/answer, PUT …/consent.
 */

type Step = { kind: 'intro' } | { kind: 'question'; index: number } | { kind: 'done' } | { kind: 'welfare'; w: NonNullable<AnswerResult['welfare']> };

const dateWords = (ymd?: string) => (ymd ? new Date(`${ymd}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) : '');
const whenWords = (iso?: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');
const primary = 'w-full rounded-2xl bg-blue-600 px-5 py-3.5 text-base font-semibold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-40 disabled:shadow-none focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/40 cursor-pointer';

export function LearnPage() {
  const { webToken = '' } = useParams();
  const [data, setData] = useState<PublicLearn | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>({ kind: 'intro' });
  const [last, setLast] = useState<AnswerResult | null>(null);
  const [recap, setRecap] = useState<RecapBullet[]>([]);

  useEffect(() => {
    if (!webToken) return;
    publicLearnApi.load(webToken)
      .then((d) => { setData(d); document.title = `Learning check · ${d.check.courseCode ?? d.school.name}`; })
      .catch((e: { status?: number; message?: string }) => setError(
        e.status === 404 ? 'This link isn’t valid. Open the full link from your email.'
          : e.status === 409 ? (e.message && e.message !== 'unavailable' ? `${e.message}.` : 'This check is closed.')
            : 'This check can’t be shown right now. Please try again in a moment.',
      ));
  }, [webToken]);

  const todo = data ? data.check.questions.filter((q) => !(data.check.answered ?? []).includes(q.questionId)) : [];
  const next = (index: number) => setStep(index < todo.length ? { kind: 'question', index } : { kind: 'done' });
  const totalSecs = todo.reduce((t, q) => t + (q.seconds ?? 45), 0);

  return (
    <main className="min-h-screen bg-gradient-to-b from-blue-50 to-slate-100 dark:from-slate-950 dark:to-slate-950 px-4 py-6 sm:py-12 flex justify-center">
      <div className="w-full max-w-md space-y-4">
        {error && (
          <div className="rounded-3xl bg-white dark:bg-slate-900 p-8 shadow-xl text-center">
            <AlertTriangle size={32} className="mx-auto text-amber-500" aria-hidden />
            <p className="mt-4 text-base text-slate-700 dark:text-slate-300">{error}</p>
          </div>
        )}
        {!error && !data && <p className="flex items-center justify-center gap-2 pt-20 text-sm text-slate-500" role="status"><Loader2 size={16} className="animate-spin" /> Loading your check…</p>}

        {data && (
          <div className="overflow-hidden rounded-3xl bg-white dark:bg-slate-900 shadow-xl">
            <header className="flex items-center gap-3 px-6 pt-6">
              {logoUrl(data.school.logo) && <img src={logoUrl(data.school.logo)!} alt="" className="h-10 w-10 rounded-xl object-contain bg-white" />}
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">Learning check</p>
                <p className="truncate font-semibold text-slate-950 dark:text-white">{data.school.name}</p>
              </div>
            </header>

            {step.kind === 'intro' && <Intro data={data} remaining={todo.length} secs={totalSecs} onStart={() => next(0)} />}
            {step.kind === 'question' && todo[step.index] && (
              <QuestionStep key={todo[step.index]!.questionId} webToken={webToken} responseId={data.check.responseId} q={todo[step.index]!} number={step.index + 1} total={todo.length}
                onResult={(r) => { setLast(r); if (r.recap?.length) setRecap(r.recap); if (r.welfare) setStep({ kind: 'welfare', w: r.welfare }); }}
                onNext={() => next(step.index + 1)} />
            )}
            {step.kind === 'done' && <Done webToken={webToken} name={data.student.firstName} last={last} recap={recap} askConsent={data.consentAsked === false} />}
            {step.kind === 'welfare' && <Welfare w={step.w} />}
          </div>
        )}
        <p className="text-center text-xs text-slate-500">Powered by Tcheck</p>
      </div>
    </main>
  );
}

function Intro({ data, remaining, secs, onStart }: { data: PublicLearn; remaining: number; secs: number; onStart: () => void }) {
  const c = data.check;
  return (
    <div className="px-6 pb-6 pt-5 space-y-4">
      <h1 className="text-2xl font-bold text-slate-950 dark:text-white">Hi {data.student.firstName} <span aria-hidden>👋</span></h1>
      <p className="text-base text-slate-700 dark:text-slate-300">
        {[c.courseCode, c.courseName].filter(Boolean).join(' ')}{c.classDate ? `, ${dateWords(c.classDate)}` : ''}.
      </p>
      {remaining > 0 && (
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="rounded-full bg-blue-50 dark:bg-blue-500/15 px-3 py-1 font-medium text-blue-800 dark:text-blue-200">
            {c.attempt === 2 ? '🔁 One more try' : `📝 ${remaining} question${remaining === 1 ? '' : 's'}`}
          </span>
          <span className="rounded-full bg-slate-100 dark:bg-white/10 px-3 py-1 font-medium text-slate-700 dark:text-slate-300">⏱ {minutesWords(secs)}</span>
        </div>
      )}
      <p className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
        🧠 {c.unsupervisedNote ?? 'From memory: no notes, no searching. It only helps if it comes from you.'} No marks.
      </p>
      {remaining > 0
        ? <button type="button" onClick={onStart} className={primary}>Start</button>
        : <p className="text-sm text-slate-600 dark:text-slate-400">You've already answered this check. Thank you.</p>}
    </div>
  );
}

/** The gentle timer: counts down the question's time; past it, it says "take your time" (never cuts off). */
function Timer({ seconds, startedAt }: { seconds: number; startedAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = seconds - Math.floor((now - startedAt) / 1000);
  const frac = Math.max(0, Math.min(1, left / seconds));
  return (
    <div className="space-y-1.5" aria-live="off">
      <div className="flex items-center justify-end">
        <span className={clsx('rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums', left > 10 ? 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300' : left > 0 ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200' : 'bg-slate-100 text-slate-500 dark:bg-white/10')}>
          {left > 0 ? `⏱ ${clock(left)}` : 'Take your time'}
        </span>
      </div>
      <div className="h-1 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden" aria-hidden>
        <div className={clsx('h-full rounded-full transition-[width] duration-1000 ease-linear', left > 10 ? 'bg-blue-500' : 'bg-amber-500')} style={{ width: `${frac * 100}%` }} />
      </div>
    </div>
  );
}

/** How sure: a 1–5 slider with a number and a face; nothing is chosen until the student moves it. */
export function SureSlider({ value, onChange, id }: { value: Confidence | null; onChange: (v: Confidence) => void; id: string }) {
  const c = CONFIDENCE.find((x) => x.value === value);
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <p className="text-base font-medium text-slate-950 dark:text-white" id={id}>How sure are you?</p>
        <p className="text-sm text-slate-600 dark:text-slate-300 min-h-[1.25rem]" aria-live="polite">
          {c ? <><span className="text-xl align-middle" aria-hidden>{c.emoji}</span> <span className="font-semibold tabular-nums">{c.value}</span> · {c.label}</> : <span className="text-slate-400">Slide to choose</span>}
        </p>
      </div>
      <input type="range" min={1} max={5} step={1} value={value ?? 3} aria-labelledby={id} aria-valuetext={c ? `${c.value}, ${c.label}` : 'Not chosen'}
        onChange={(e) => onChange(Number(e.target.value) as Confidence)} onClick={(e) => onChange(Number((e.target as HTMLInputElement).value) as Confidence)}
        className={clsx('w-full h-2 cursor-pointer accent-blue-600', !c && 'opacity-40')} />
      <div className="flex justify-between px-0.5 text-lg select-none" aria-hidden>
        {CONFIDENCE.map((x) => <button key={x.value} type="button" tabIndex={-1} onClick={() => onChange(x.value)} className={clsx('w-8 text-center transition-transform cursor-pointer', value === x.value ? 'scale-125' : 'opacity-50')}>{x.emoji}</button>)}
      </div>
    </div>
  );
}

function QuestionStep({ webToken, responseId, q, number, total, onResult, onNext }: {
  webToken: string; responseId: string; q: CheckQuestion; number: number; total: number;
  onResult: (r: AnswerResult) => void; onNext: () => void;
}) {
  const tap = q.format === 'TAP' ? q.tap : undefined;
  const prompt = (tap ?? q.typed)?.prompt ?? '';
  const shownAt = useRef(Date.now());
  const [choice, setChoice] = useState('');
  const [order, setOrder] = useState<string[]>(() => (tap?.kind === 'ORDER' ? (tap.options ?? []).map((o) => o.id) : []));
  const [blank, setBlank] = useState('');
  const [typed, setTyped] = useState('');
  const [confidence, setConfidence] = useState<Confidence | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [result, setResult] = useState<AnswerResult | null>(null);
  const wordBank = tap?.kind === 'BLANK' && (tap.options?.length ?? 0) > 0;

  const answer: Answer | null = !tap ? (typed.trim() ? typed.trim() : null)
    : tap.kind === 'ORDER' ? order
      : tap.kind === 'BLANK' ? (blank.trim() ? [blank.trim()] : null)
        : choice || null;
  const move = (i: number, d: -1 | 1) => { const n = [...order]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j]!, n[i]!]; setOrder(n); };

  const send = async () => {
    if (answer === null || !confidence) return;
    setBusy(true); setErr('');
    try {
      const r = await publicLearnApi.answer(webToken, { responseId, questionId: q.questionId, variantId: q.variantId, answer, confidence, elapsedMs: Date.now() - shownAt.current });
      setResult(r); onResult(r);
    } catch (e) {
      const status = (e as { status?: number }).status;
      setErr(status === 409 ? 'This check has just closed.' : 'That didn’t send. Your answer is still here; try again.');
    } finally { setBusy(false); }
  };

  const optionCls = (on: boolean) => clsx('w-full text-left rounded-2xl border-2 px-4 py-3 text-base transition-colors cursor-pointer focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/30',
    on ? 'border-blue-600 bg-blue-50 text-slate-950 dark:bg-blue-500/15 dark:text-white' : 'border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200 hover:border-slate-300');
  const [before, after] = prompt.split(/_{3,}/);
  const blankText = wordBank ? tap!.options!.find((o) => o.id === blank)?.text : blank;

  return (
    <div className="px-6 pb-6 pt-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Question {number} of {total}{q.apply && <span className="ml-2 normal-case tracking-normal rounded-full bg-violet-100 dark:bg-violet-500/20 px-2 py-0.5 text-violet-800 dark:text-violet-200">🧩 Apply it</span>}
        </p>
      </div>
      {!result && <div className="-mt-2"><Timer seconds={q.seconds ?? 45} startedAt={shownAt.current} /></div>}
      <h1 className="text-lg font-semibold leading-snug text-slate-950 dark:text-white" id={`q-${q.questionId}`}>
        {tap?.kind === 'BLANK' && after !== undefined
          ? <>{before}<span className={clsx('mx-1 inline-block min-w-[4rem] border-b-2 px-1 text-center', blankText ? 'border-blue-600 text-blue-700 dark:text-blue-300' : 'border-slate-400 text-transparent')}>{blankText || '____'}</span>{after}</>
          : prompt}
      </h1>

      {!result && (
        <fieldset aria-labelledby={`q-${q.questionId}`} disabled={busy} className="space-y-2">
          {tap && (tap.kind === 'MCQ' || tap.kind === 'TF') && (tap.options ?? []).map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={choice === o.id} onClick={() => setChoice(o.id)} className={optionCls(choice === o.id)}>{o.text}</button>
          ))}
          {tap?.kind === 'ORDER' && (
            <ol className="space-y-2" aria-label="Put these in order">
              {order.map((id, i) => (
                <li key={id} className="flex items-center gap-2 rounded-2xl border-2 border-slate-200 dark:border-white/10 px-3 py-2">
                  <span className="w-6 text-sm font-semibold text-slate-500 tabular-nums">{i + 1}</span>
                  <span className="flex-1 text-base text-slate-800 dark:text-slate-200">{tap.options?.find((o) => o.id === id)?.text}</span>
                  <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="p-2 rounded-lg disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"><ArrowUp size={16} /></button>
                  <button type="button" aria-label="Move down" disabled={i === order.length - 1} onClick={() => move(i, 1)} className="p-2 rounded-lg disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"><ArrowDown size={16} /></button>
                </li>
              ))}
            </ol>
          )}
          {tap?.kind === 'BLANK' && (wordBank
            ? <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Fill the gap">
                {tap.options!.map((o) => (
                  <button key={o.id} type="button" role="radio" aria-checked={blank === o.id} onClick={() => setBlank(o.id)}
                    className={clsx('rounded-full border-2 px-4 py-2 text-base cursor-pointer', blank === o.id ? 'border-blue-600 bg-blue-50 dark:bg-blue-500/15 text-slate-950 dark:text-white' : 'border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200')}>{o.text}</button>
                ))}
              </div>
            : <input aria-label="Your answer" value={blank} onChange={(e) => setBlank(e.target.value)}
                className="w-full rounded-2xl border-2 border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 px-4 py-3 text-base text-slate-950 dark:text-white focus:outline-none focus:border-blue-600" />)}
          {!tap && (
            <textarea aria-label="Your answer" rows={4} maxLength={4000} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="A sentence or two, in your own words"
              className="w-full rounded-2xl border-2 border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 px-4 py-3 text-base text-slate-950 dark:text-white focus:outline-none focus:border-blue-600" />
          )}
        </fieldset>
      )}

      {!result && answer !== null && (
        <div className="space-y-4 rounded-2xl bg-slate-50 dark:bg-white/5 px-4 py-4">
          <SureSlider value={confidence} onChange={setConfidence} id={`sure-${q.questionId}`} />
        </div>
      )}
      {!result && (
        <button type="button" disabled={answer === null || !confidence || busy} onClick={() => void send()} className={clsx(primary, 'inline-flex items-center justify-center gap-2')}>
          {busy ? <><Loader2 size={16} className="animate-spin" /> {q.format === 'TYPED' ? 'TALI is reading your answer…' : 'Checking…'}</> : 'Check my answer'}
        </button>
      )}
      {err && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{err}</p>}

      {result && !result.welfare && (
        <div className="space-y-4" aria-live="polite">
          <ResultCard r={result} />
          <button type="button" onClick={onNext} autoFocus className={primary}>{number < total ? 'Next question' : 'Finish'}</button>
        </div>
      )}
    </div>
  );
}

function ResultCard({ r }: { r: AnswerResult }) {
  const f = r.feedback ?? {};
  if (!r.result) {
    return <div className="rounded-2xl bg-slate-50 dark:bg-white/5 px-4 py-4 text-base text-slate-800 dark:text-slate-200" role="status">📨 Your lecturer will read this one.</div>;
  }
  return (
    <div className="rounded-2xl bg-slate-50 dark:bg-white/5 px-4 py-4 space-y-2.5" role="status">
      <span className={clsx('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ring-1', RESULT_TONE[r.result])}><span aria-hidden>{RESULT_EMOJI[r.result]}</span>{RESULT_WORD[r.result]}</span>
      {r.result === 'RIGHT' && f.why && <p className="text-base text-slate-800 dark:text-slate-200">{f.why}</p>}
      {r.result !== 'RIGHT' && f.wrong && <p className="text-base text-slate-800 dark:text-slate-200">{f.wrong}</p>}
      {r.result !== 'RIGHT' && f.missing && <p className="text-base text-slate-800 dark:text-slate-200">What was missing: {f.missing}</p>}
      {r.result !== 'RIGHT' && f.modelAnswer && <p className="text-base text-slate-800 dark:text-slate-200"><span className="font-semibold">A good answer: </span>{f.modelAnswer}</p>}
      {r.result === 'PARTLY' && f.hint && <p className="text-base text-slate-800 dark:text-slate-200">You got part of it; one idea is missing.</p>}
      {f.hint ? <p className="text-sm text-slate-700 dark:text-slate-300">📖 {f.hint}</p>
        : f.slide ? <p className="text-sm text-slate-700 dark:text-slate-300">📖 {r.result === 'RIGHT' ? `From slide ${f.slide}` : `Look again at slide ${f.slide}`}</p> : null}
      {f.revealAt && <p className="text-sm text-slate-600 dark:text-slate-400">🔓 The full answer opens {whenWords(f.revealAt)}, when the check closes.</p>}
      {r.encouragement?.text && <p className="text-sm italic text-slate-700 dark:text-slate-300">{r.encouragement.text}</p>}
    </div>
  );
}

function Done({ webToken, name, last, recap, askConsent }: { webToken: string; name: string; last: AnswerResult | null; recap: RecapBullet[]; askConsent: boolean }) {
  const [consent, setConsent] = useState<'ask' | 'saving' | 'done'>(askConsent ? 'ask' : 'done');
  const save = async (research: boolean) => {
    setConsent('saving');
    try { await publicLearnApi.consent(webToken, { shareNameWithLecturer: false, research }); } catch { /* optional: never block the student */ }
    setConsent('done');
  };
  const bullets = recapBullets(recap);
  return (
    <div className="px-6 pb-8 pt-6 space-y-4" role="status">
      <div className="text-center space-y-1">
        <p className="text-4xl" aria-hidden>🎉</p>
        <h1 className="text-2xl font-bold text-slate-950 dark:text-white">Done, {name}</h1>
        {last?.milestone?.text && <p className="text-base font-medium text-slate-800 dark:text-slate-200">{last.milestone.text}</p>}
      </div>
      {bullets.length > 0 && (
        <div className="rounded-2xl bg-blue-50 dark:bg-blue-500/10 px-4 py-3">
          <p className="text-sm font-semibold text-slate-950 dark:text-white">📚 What the class covered</p>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
            {bullets.map((b, i) => <li key={i}>{b.text}{b.slide ? <span className="text-slate-500"> (slide {b.slide})</span> : null}</li>)}
          </ul>
        </div>
      )}
      {consent !== 'done' && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 px-4 py-3 space-y-2">
          <p className="text-sm text-slate-800 dark:text-slate-200">🔬 May your answers be used, <span className="font-semibold">without your name</span>, in your university's research on how students learn? Optional, and you can change it later.</p>
          <div className="flex gap-2">
            <button type="button" disabled={consent === 'saving'} onClick={() => void save(true)} className="flex-1 rounded-xl bg-slate-900 dark:bg-white px-3 py-2 text-sm font-semibold text-white dark:text-slate-900 cursor-pointer">Yes, that's fine</button>
            <button type="button" disabled={consent === 'saving'} onClick={() => void save(false)} className="flex-1 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">No thanks</button>
          </div>
        </div>
      )}
      <p className="text-center text-sm text-slate-600 dark:text-slate-400">Thanks for checking in on your learning. You can close this page.</p>
    </div>
  );
}

function Welfare({ w }: { w: NonNullable<AnswerResult['welfare']> }) {
  const c = w.contact;
  return (
    <div className="px-6 pb-8 pt-6 space-y-3" role="alert">
      <HeartHandshake size={32} className="text-blue-600" aria-hidden />
      <p className="text-base text-slate-800 dark:text-slate-200">{w.message}</p>
      {(c.name || c.phone || c.email) && (
        <div className="rounded-2xl bg-blue-50 dark:bg-blue-500/10 px-4 py-3 space-y-1">
          {c.name && <p className="font-semibold text-slate-950 dark:text-white">{c.name}</p>}
          {c.phone && <p><a className="text-blue-700 dark:text-blue-300 underline text-base" href={`tel:${c.phone.replace(/\s+/g, '')}`}>{c.phone}</a></p>}
          {c.email && <p><a className="text-blue-700 dark:text-blue-300 underline text-base" href={`mailto:${c.email}`}>{c.email}</a></p>}
        </div>
      )}
    </div>
  );
}

export default LearnPage;
