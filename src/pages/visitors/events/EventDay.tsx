import { useState } from 'react';
import { SearchInput } from '../../../components/ui/SearchInput';
import { useApi } from '../../../hooks/useApi';
import { Avatar, ListSkeleton, MetricStrip, Pill } from '../visitorsUi';
import { badgeNo, dayLabel, type Live } from './eventsApi';

/** The registration desk's screen: who has arrived, who hasn't. Refreshes by itself. */
export function EventDay({ eventId }: { eventId: string }) {
  const [day, setDay] = useState('');
  const [search, setSearch] = useState('');
  const { data, loading } = useApi<Live>(`/visitor-events/${eventId}/live${day ? `?day=${day}` : ''}`, { refetchIntervalMs: 4000, refetchWhenVisible: true });
  if (loading && !data) return <ListSkeleton />;
  if (!data) return null;
  const q = search.trim().toLowerCase();
  const match = (x: { name: string; company: string | null; badgeNumber: number | null }) => !q || x.name.toLowerCase().includes(q) || x.company?.toLowerCase().includes(q) || badgeNo(x.badgeNumber).includes(q);
  const arrivals = data.arrivals.filter(match); const missing = data.missing.filter(match);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">{data.days.map((d) => <button key={d} type="button" aria-pressed={d === data.day} onClick={() => setDay(d)} className={`rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ${d === data.day ? 'bg-[#004aad] text-white ring-[#004aad]' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10'}`}>{dayLabel(d)}</button>)}</div>
        <div className="w-full sm:w-72"><SearchInput aria-label="Find a delegate" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a delegate" /></div>
      </div>
      <MetricStrip items={[{ label: 'Expected', value: data.expected.toLocaleString() }, { label: 'In now', value: data.insideNow.toLocaleString(), tone: data.insideNow ? 'good' : 'default' }, { label: 'Arrived', value: data.arrived.toLocaleString(), hint: data.expected ? `${Math.round((data.arrived / data.expected) * 100)}%` : undefined }, { label: 'Not yet arrived', value: data.notYet.toLocaleString(), tone: data.isToday && data.notYet ? 'warn' : 'default' }]} />
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="glass-card overflow-hidden"><h2 className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-950 dark:border-white/10 dark:text-white">Arrivals</h2>
          {arrivals.length === 0 ? <p className="px-5 py-10 text-center text-sm text-slate-500">{data.isToday ? 'Nobody has arrived yet.' : 'No arrivals on this day.'}</p> : (
            <ul className="max-h-[32rem] divide-y divide-slate-50 overflow-y-auto dark:divide-white/5">{arrivals.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-5 py-3"><Avatar name={a.name} size={36} /><div className="min-w-0 flex-1"><p className="truncate font-semibold text-slate-950 dark:text-white">{a.name}{a.role && <span className="ml-2 text-xs font-medium text-violet-700 dark:text-violet-300">{a.role}</span>}</p><p className="truncate text-xs text-slate-500">{[a.company, a.gate ?? a.how].filter(Boolean).join(' · ')}</p></div><div className="text-right"><p className="text-sm font-medium tabular-nums text-slate-900 dark:text-white">{new Date(a.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</p>{a.inside ? <Pill tone="green">In</Pill> : <Pill>Out</Pill>}</div></li>))}</ul>)}
        </section>
        <section className="glass-card overflow-hidden"><h2 className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-950 dark:border-white/10 dark:text-white">Not yet arrived</h2>
          {missing.length === 0 ? <p className="px-5 py-10 text-center text-sm text-slate-500">{q ? 'Nobody matches.' : 'Everyone is here.'}</p> : (
            <ul className="max-h-[32rem] divide-y divide-slate-50 overflow-y-auto dark:divide-white/5">{missing.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-5 py-2.5"><span className="w-12 text-xs tabular-nums text-slate-400">{badgeNo(m.badgeNumber)}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-900 dark:text-white">{m.name}{m.role && <span className="ml-2 text-xs text-violet-700 dark:text-violet-300">{m.role}</span>}</p><p className="truncate text-xs text-slate-500">{m.company}</p></div>{m.phone && <a href={`tel:${m.phone}`} className="text-xs font-medium text-[#004aad] hover:underline dark:text-blue-300">{m.phone}</a>}</li>))}</ul>)}
        </section>
      </div>
    </div>
  );
}
