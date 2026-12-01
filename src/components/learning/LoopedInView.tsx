import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { LifeBuoy, StickyNote, X } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api } from '../../lib/api';
import { GlassCard } from '../ui/GlassCard';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { CaseLearningBlock, type CaseLearning } from './CaseLearningBlock';
import { lcInput, lcMuted } from './styles';

/**
 * Follow-ups for a lecturer kept in the loop (Learning checks, `loopInLecturer`): the open cases
 * about their units, each readable (why, the timeline with sensitive notes hidden, the Learning
 * checks block) with one action — add a note. Ownership never changes.
 * Server: GET /follow-ups/looped-in, GET /follow-ups/looped-in/:id, POST /follow-ups/looped-in/:id/note.
 */

interface LoopedRow { id: string; status: string; openedAt: string; courseId: string | null; student: string }
interface LoopedCase {
  id: string; status: string; openedAt: string; closedAt: string | null;
  student: { name: string; studentNumber: string | null };
  reasons: unknown[];
  timeline: { id: string; kind: string; at: string; sensitive: boolean; body: string | null }[];
  learning: CaseLearning | null;
}
const day = (s: string) => new Date(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const STATUS: Record<string, string> = { OPEN: 'Open', CONTACTED: 'Contacted', ESCALATED: 'Escalated', CLOSED: 'Closed' };
const reasonText = (r: unknown) => (typeof r === 'string' ? r : r && typeof r === 'object' && 'text' in r ? String((r as { text: unknown }).text) : '');

export function LoopedInView() {
  const { data, loading, error } = useApi<{ cases: LoopedRow[] }>('/follow-ups/looped-in');
  const [openId, setOpenId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('case'));
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-500"><LifeBuoy size={22} /></div>
        <div>
          <h1 className="text-2xl font-bold text-slate-950 dark:text-white">Follow-ups</h1>
          <p className={clsx('text-sm mt-1 max-w-3xl', lcMuted)}>Students in your units whom the school is reaching out to. You can read each case and add a note for the adviser; the adviser keeps the case.</p>
        </div>
      </div>
      <GlassCard className="!p-0 overflow-hidden">
        {loading && !data ? <p className={clsx('p-5 text-sm', lcMuted)}>Loading…</p>
          : error || !data?.cases.length ? <EmptyState icon={LifeBuoy} title="No cases about your units right now." />
          : (
            <ul className="divide-y divide-gray-100 dark:divide-white/5">
              {data.cases.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => setOpenId(c.id)} className="w-full text-left px-5 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-gray-50 dark:hover:bg-white/5">
                    <span className="font-medium text-slate-950 dark:text-white">{c.student}</span>
                    <span className={clsx('text-xs', lcMuted)}>{STATUS[c.status] ?? c.status} · opened {day(c.openedAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
      </GlassCard>
      {openId && <LoopedPanel id={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function LoopedPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, setData, error } = useApi<LoopedCase>(`/follow-ups/looped-in/${encodeURIComponent(id)}`);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const save = async () => {
    setBusy(true); setMsg('');
    try { setData(await api.post<LoopedCase>(`/follow-ups/looped-in/${encodeURIComponent(id)}/note`, { note: note.trim() })); setNote(''); setMsg('Note added.'); }
    catch (e) { setMsg(e instanceof Error ? e.message : 'Could not add the note'); } finally { setBusy(false); }
  };
  const title = 'text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2';
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/30 backdrop-blur-[2px]" onClick={onClose}>
      <div role="dialog" aria-label={data ? `Follow-up for ${data.student.name}` : 'Follow-up'} className="w-full max-w-xl h-full overflow-y-auto bg-white dark:bg-slate-900 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-gray-100 dark:border-white/10 px-5 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-950 dark:text-white truncate">{data?.student.name ?? 'Follow-up'}</h2>
            {data && <p className={clsx('text-xs', lcMuted)}>{data.student.studentNumber ?? ''} · opened {day(data.openedAt)} · {STATUS[data.status] ?? data.status}</p>}
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-white/10 cursor-pointer"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-5">
          {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
          {data && (
            <>
              {data.reasons.length > 0 && (
                <section><h3 className={title}>Why</h3><ul className="text-sm space-y-1 text-slate-800 dark:text-slate-200">{data.reasons.map(reasonText).filter(Boolean).slice(-4).map((r) => <li key={r}>{r}</li>)}</ul></section>
              )}
              {data.learning && <CaseLearningBlock data={data.learning} titleClass={title} />}
              {data.status !== 'CLOSED' && (
                <section className="space-y-2">
                  <h3 className={title}>Add a note for the adviser</h3>
                  <textarea aria-label="Note" rows={3} maxLength={2000} className={clsx(lcInput, 'w-full')} value={note} onChange={(e) => setNote(e.target.value)} />
                  <Button size="sm" disabled={busy || !note.trim()} onClick={() => void save()}><StickyNote size={14} className="mr-1.5" />Save note</Button>
                  {msg && <p role="status" className={clsx('text-xs', lcMuted)}>{msg}</p>}
                </section>
              )}
              <section>
                <h3 className={title}>Timeline</h3>
                <ol className="space-y-2">
                  {[...data.timeline].reverse().map((e) => (
                    <li key={e.id} className="text-sm">
                      <p className="text-slate-950 dark:text-white">{e.kind === 'NOTE' ? 'Note' : e.kind.replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase())} <span className={clsx('text-xs', lcMuted)}>{day(e.at)}</span></p>
                      {e.body ? <p className="mt-0.5 whitespace-pre-line rounded-lg bg-gray-50 dark:bg-white/5 px-3 py-2 text-slate-700 dark:text-slate-300">{e.body}</p> : e.sensitive ? <p className={clsx('text-xs italic', lcMuted)}>Sensitive note, hidden</p> : null}
                    </li>
                  ))}
                </ol>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
