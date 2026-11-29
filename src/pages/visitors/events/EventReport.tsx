import { useState } from 'react';
import { Download } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '../../../components/ui/Button';
import { useApi } from '../../../hooks/useApi';
import { api } from '../../../lib/api';
import { duration } from '../visitorsApi';
import { ListSkeleton, MetricStrip } from '../visitorsUi';
import { badgeNo, dayLabel, errText, saveBlob, type Report } from './eventsApi';

const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '');
/** A leading = + - @ would run as a formula when the file is opened. */
const safe = (v: string) => (/^[=+\-@\t]/.test(v) ? `'${v}` : v);

function table(r: Report): string[][] {
  const head = ['Badge', 'Name', 'Email', 'Phone', 'Company', 'Role', 'Days attended', ...r.event.days.flatMap((d) => [`${dayLabel(d)} in`, `${dayLabel(d)} out`, `${dayLabel(d)} minutes`]), 'Note'];
  return [head, ...r.people.map((p) => [badgeNo(p.badgeNumber), p.name, p.email ?? '', p.phone ?? '', p.company ?? '', p.role ?? '', String(p.daysAttended), ...p.days.flatMap((d) => [time(d.in), time(d.out), d.minutes ? String(d.minutes) : '']), p.removed ? 'Removed' : p.daysAttended || !r.perDay.every((d) => d.past) ? '' : 'Did not attend'])];
}

/** After (or during) the event: attendance per day, arrivals by hour, who didn't come, and the export. */
export function EventReport({ eventId }: { eventId: string }) {
  const { data: r, loading } = useApi<Report>(`/visitor-events/${eventId}/report`);
  const [error, setError] = useState<string | null>(null);
  if (loading && !r) return <ListSkeleton />;
  if (!r) return null;
  const over = r.perDay.every((d) => d.past);
  const fileName = `${r.event.name.replace(/[^\w -]+/g, '').trim() || 'Event'} attendance`;
  const excel = async () => {
    setError(null);
    try {
      const { default: write } = await import('write-excel-file/browser');
      const bold = (value: string) => ({ value, fontWeight: 'bold' as const, backgroundColor: '#E8EEF8' });
      const people = table(r).map((row, i) => row.map((v) => (i === 0 ? bold(v) : { value: safe(v) })));
      const days = [[bold('Day'), bold('Attended'), bold('Of'), bold('%'), bold('Average minutes')], ...r.perDay.map((d) => [{ value: dayLabel(d.day) }, { value: d.attended, type: Number }, { value: r.expected, type: Number }, { value: d.rate, type: Number }, { value: d.averageMinutes ?? '' }])];
      const none = [[bold('Name'), bold('Company'), bold('Email'), bold('Phone')], ...r.noShows.map((n) => [n.name, n.company ?? '', n.email ?? '', n.phone ?? ''].map((v) => ({ value: safe(v) })))];
      await write([{ data: people, sheet: 'Delegates', columns: [{ width: 8 }, { width: 28 }, { width: 28 }] }, { data: days, sheet: 'Per day' }, { data: none, sheet: 'Did not attend', columns: [{ width: 28 }, { width: 24 }, { width: 28 }] }] as never).toFile(`${fileName}.xlsx`);
      await api.post(`/visitor-events/${eventId}/exported`, { format: 'xlsx' });
    } catch (e) { setError(errText(e)); }
  };
  const csv = async () => {
    saveBlob(new Blob(['\ufeff', table(r).map((row) => row.map((v) => `"${safe(v).replace(/"/g, '""')}"`).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), `${fileName}.csv`);
    await api.post(`/visitor-events/${eventId}/exported`, { format: 'csv' }).catch(() => null);
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-600 dark:text-slate-400">{r.started ? 'A day Tcheck closed because nobody scanned out counts as attended, but not towards time on site.' : 'The event has not started yet.'}</p><span className="flex gap-2"><Button size="sm" variant="secondary" onClick={() => void excel()}><Download size={14} />Excel</Button><Button size="sm" variant="ghost" onClick={() => void csv()}>CSV</Button></span></div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <MetricStrip items={[{ label: 'Registered', value: r.expected.toLocaleString() }, { label: 'Came at least once', value: r.attendedAny.toLocaleString(), hint: r.expected ? `${Math.round((r.attendedAny / r.expected) * 100)}%` : undefined }, { label: over ? 'Did not come' : 'Not come yet', value: r.started ? r.noShows.length.toLocaleString() : '—' }]} />
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="glass-card p-5"><h2 className="text-sm font-semibold text-slate-950 dark:text-white">Attendance per day</h2>
          <ul className="mt-4 space-y-3">{r.perDay.map((d) => (<li key={d.day}><div className="flex justify-between text-sm"><span className="text-slate-700 dark:text-slate-300">{dayLabel(d.day)}</span><span className="tabular-nums text-slate-500"><strong className="text-slate-950 dark:text-white">{d.attended.toLocaleString()}</strong> ({d.rate}%){d.averageMinutes ? ` · ${duration(d.averageMinutes)} on average` : ''}</span></div><div className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-white/10"><div className="h-full rounded-full bg-[#004aad] dark:bg-blue-400" style={{ width: `${d.rate}%` }} /></div></li>))}</ul>
        </section>
        <section className="glass-card p-5"><h2 className="text-sm font-semibold text-slate-950 dark:text-white">First arrivals by hour, all days</h2>
          <div className="mt-3 h-56" role="img" aria-label="First arrivals by hour"><ResponsiveContainer width="100%" height="100%"><BarChart data={r.perHour.map((h) => ({ hour: `${String(h.hour).padStart(2, '0')}:00`, arrivals: h.arrivals }))} margin={{ top: 18, right: 4, bottom: 0, left: -24 }}><CartesianGrid stroke="rgba(148,163,184,0.2)" vertical={false} /><XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} interval={1} /><YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} /><Tooltip cursor={{ fill: 'rgba(148,163,184,0.12)' }} /><Bar dataKey="arrivals" name="Arrivals" fill="#2563eb" radius={[4, 4, 0, 0]} isAnimationActive={false}><LabelList dataKey="arrivals" position="top" formatter={((v: unknown) => (Number(v) ? String(v) : '')) as never} style={{ fontSize: 11, fill: '#64748b' }} /></Bar></BarChart></ResponsiveContainer></div>
        </section>
      </div>
      {r.started && <section className="glass-card overflow-hidden"><h2 className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-950 dark:border-white/10 dark:text-white">{over ? 'Did not come' : 'Not come yet'} ({r.noShows.length.toLocaleString()})</h2>{r.noShows.length === 0 ? <p className="px-5 py-6 text-sm text-slate-500">Everyone came at least once.</p> : <ul className="max-h-80 divide-y divide-slate-50 overflow-y-auto dark:divide-white/5">{r.noShows.map((n) => <li key={n.id} className="flex flex-wrap justify-between gap-2 px-5 py-2.5 text-sm"><span className="font-medium text-slate-900 dark:text-white">{n.name}</span><span className="text-slate-500">{[n.company, n.email, n.phone].filter(Boolean).join(' · ')}</span></li>)}</ul>}</section>}
    </div>
  );
}
