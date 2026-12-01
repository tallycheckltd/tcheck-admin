import type { Result } from '../../lib/learningChecks';
/** Shared classes for the Learning checks screens (match TaliAgentsSettings / FollowUpsPage). */
export const lcMuted = 'text-slate-600 dark:text-slate-400';
export const lcInput = 'rounded-xl px-3 py-2 text-sm bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/35';

export const lcSectionTitle = 'text-sm font-semibold text-slate-950 dark:text-white';

/** Right in green, Partly in amber, Missed in neutral grey (never red). Never a number. */
export const RESULT_TONE: Record<Result, string> = {
  RIGHT: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20 dark:bg-emerald-500/15 dark:text-emerald-300',
  PARTLY: 'bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-300',
  MISSED: 'bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-white/10 dark:text-slate-300',
};
