import { clsx } from 'clsx';
import { Lightbulb } from 'lucide-react';
import { lcMuted } from './styles';

/** What a Follow-ups case shows about the student's Learning checks (only students who chose to share their name). */
export interface CaseLearning { answered: number; offered?: number; covered: string[]; partly?: string[]; missed: string[] }

/**
 * Follow-ups → case panel: a read-only "Learning checks" block, context for the adviser. It never
 * opens, changes or closes a case. The server sends it only for students who opted in to sharing
 * their name, and only while the school has Learning checks on.
 */
export function CaseLearningBlock({ data, titleClass }: { data: CaseLearning; titleClass: string }) {
  const chip = 'px-2 py-0.5 rounded-full text-xs';
  return (
    <section aria-label="Learning checks">
      <h3 className={titleClass}>Learning checks</h3>
      <div className="rounded-2xl bg-gray-50 dark:bg-white/5 p-4 space-y-2.5">
        <p className="text-sm text-slate-950 dark:text-white flex items-center gap-2">
          <Lightbulb size={15} className="text-amber-500 shrink-0" />
          <span>Answered <span className="font-semibold tabular-nums">{data.answered}</span>{typeof data.offered === 'number' ? <> of <span className="tabular-nums">{data.offered}</span></> : null} checks</span>
        </p>
        {data.covered.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5"><span className={clsx('text-xs w-16', lcMuted)}>Covered</span>{data.covered.map((t) => <span key={t} className={clsx(chip, 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300')}>{t}</span>)}</div>
        )}
        {(data.partly?.length ?? 0) > 0 && (
          <div className="flex flex-wrap items-center gap-1.5"><span className={clsx('text-xs w-16', lcMuted)}>Partly</span>{data.partly!.map((t) => <span key={t} className={clsx(chip, 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300')}>{t}</span>)}</div>
        )}
        {data.missed.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5"><span className={clsx('text-xs w-16', lcMuted)}>Missed</span>{data.missed.map((t) => <span key={t} className={clsx(chip, 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300')}>{t}</span>)}</div>
        )}
        {!data.answered && <p className={clsx('text-xs', lcMuted)}>No checks answered yet.</p>}
        <p className={clsx('text-[11px]', lcMuted)}>Shown because the student chose to share their name. For context only; it doesn't change the case.</p>
      </div>
    </section>
  );
}
