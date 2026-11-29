import { Link, useNavigate } from 'react-router-dom';
import { Palette, Plus, Tags } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useApi } from '../../../hooks/useApi';
import { ListSkeleton, PageHeader, Pill } from '../visitorsUi';
import { PHASE, dayLabel, plural, type Barrier, type VisitorEvent } from './eventsApi';

/** Events & badges (2026-11-29) — the school's conferences, workshops and training weeks. */
export function EventsPage() {
  const navigate = useNavigate();
  const { data, loading, error } = useApi<{ events: VisitorEvent[]; barrier: Barrier }>('/visitor-events', { refetchIntervalMs: 30_000, refetchWhenVisible: true });
  const events = data?.events ?? [];
  return (
    <div className="space-y-6">
      <PageHeader title="Events & badges" intro="Conferences, workshops and training weeks. Upload the delegate list, print badges with a QR that opens the flap barriers, email passes, and watch who has arrived."
        actions={<><Button variant="secondary" onClick={() => navigate('/visitors/events/designs')}><Palette size={16} />Badge designs</Button><Button onClick={() => navigate('/visitors/events/new')}><Plus size={16} />New event</Button></>} />
      {loading && !data ? <ListSkeleton /> : error && !data ? <EmptyState icon={Tags} title="Events can't be shown" description={error} /> : events.length === 0 ? (
        <EmptyState icon={Tags} title="No events yet" description="Create one, upload the delegates, and print their badges." action={<Button onClick={() => navigate('/visitors/events/new')}><Plus size={16} />New event</Button>} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {events.map((e) => {
            const c = e.counts; const [tone, label] = PHASE[e.phase];
            return (
              <Link key={e.id} to={`/visitors/events/${e.id}`} className="glass-card block p-5 transition-shadow hover:shadow-lg">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="truncate text-lg font-semibold text-slate-950 dark:text-white">{e.name}</p><p className="truncate text-sm text-slate-500">{e.programmeName !== e.name ? `${e.programmeName} · ` : ''}{e.datesLine} · {e.dayStart}–{e.dayEnd}</p></div>
                  <Pill tone={tone}>{label}</Pill>
                </div>
                {e.detailsDeletedAt ? <p className="mt-4 text-sm text-slate-500">Details deleted. {e.summary ? `${e.summary.attended.toLocaleString()} of ${plural(e.summary.delegates, 'delegate')} attended.` : ''}</p> : (
                  <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
                    {([['Delegates', c.delegates], ['Printed', c.printed], ['Emailed', c.emailed], e.phase === 'OPEN' ? ['In now', c.insideNow] : ['Arrived', c.arrived]] as [string, number][]).map(([k, v]) => <div key={k} className="rounded-xl bg-slate-50 px-2 py-2.5 dark:bg-white/5"><dd className="text-lg font-semibold tabular-nums text-slate-950 dark:text-white">{v.toLocaleString()}</dd><dt className="text-[11px] text-slate-500">{k}</dt></div>)}
                  </dl>
                )}
                {e.nextDay && e.phase !== 'CANCELLED' && e.phase !== 'OPEN' && <p className="mt-3 text-xs text-slate-500">Next: {dayLabel(e.nextDay.day, { weekday: 'long', day: 'numeric', month: 'long' })}</p>}
              </Link>);
          })}
        </div>
      )}
    </div>
  );
}
