import { clsx } from 'clsx';
import { RESULT_WORD, type Result } from '../../lib/learningChecks';
import { RESULT_TONE } from './styles';

export function ResultBadge({ result, className }: { result: Result | null; className?: string }) {
  if (!result) return <span className={clsx('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 bg-slate-50 text-slate-600 ring-slate-400/20 dark:bg-white/5 dark:text-slate-400', className)}>Not sorted</span>;
  return <span className={clsx('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1', RESULT_TONE[result], className)}>{RESULT_WORD[result]}</span>;
}
