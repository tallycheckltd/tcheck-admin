import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Lightbulb } from 'lucide-react';
import { learningApi, type ReviewCheck } from '../../lib/learningChecks';

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * Lecturer dashboard — one slim line when TALI's questions are waiting: "1 check to review". It
 * opens the class's attendance page at its Learning check section. Nothing shows otherwise (the
 * caller renders this only where the school has Learning checks on).
 */
export function ReviewLine() {
  const [waiting, setWaiting] = useState<ReviewCheck[]>([]);
  useEffect(() => {
    let live = true;
    learningApi.review().then((list) => { if (live) setWaiting(list.filter((c) => c.status === 'AWAITING_APPROVAL')); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  if (!waiting.length) return null;
  const first = waiting[0]!;
  const n = waiting.length;
  const when = first.willAutoSend && first.autoSendAt ? ` · ${first.courseCode} auto-sends ${time(first.autoSendAt)}` : ` · ${first.courseCode} is waiting for you`;
  return (
    <Link to={`/attendance/${first.classId}#learning-check`}
      className="glass-card px-4 py-2.5 flex items-center gap-3 text-sm text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white transition-colors group">
      <Lightbulb size={16} className="text-amber-500 shrink-0" />
      <span className="min-w-0 truncate"><span className="font-medium">{n} {n === 1 ? 'check' : 'checks'} to review</span><span className="text-slate-600 dark:text-slate-400">{when}</span></span>
      <ChevronRight size={16} className="ml-auto shrink-0 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
    </Link>
  );
}
