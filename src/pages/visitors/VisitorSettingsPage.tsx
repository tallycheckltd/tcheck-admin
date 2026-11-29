import { useEffect, useState } from 'react';
import { CheckCircle, Loader2, X } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api } from '../../lib/api';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import type { VisitorSettings, VisitorSettingsResponse } from './visitorsApi';
import { PageHeader } from './visitorsUi';

/**
 * Visitors (2026-11-13) — visitor settings (ICT Admin, School Admin). Its own page under Visitors so
 * ICT Admin, who has no school Settings page, can run the gate too.
 */

function Toggle({ id, label, help, checked, onChange }: { id: string; label: string; help: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label htmlFor={id} className="flex items-start justify-between gap-4 py-3 cursor-pointer">
      <span>
        <span className="block text-sm font-medium text-slate-950 dark:text-white">{label}</span>
        <span className="block text-xs text-slate-500 mt-0.5">{help}</span>
      </span>
      <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-blue-600 cursor-pointer" />
    </label>
  );
}

export function VisitorSettingsPage({ embedded = false }: { embedded?: boolean } = {}) {
  const Heading = embedded ? 'h2' : 'h1';
  const { data, loading } = useApi<VisitorSettingsResponse>('/visitors/settings');
  const [s, setS] = useState<VisitorSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (data) setS(data.settings); }, [data]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!s) return;
    setSaving(true); setSaved(false); setError(null);
    try {
      const r = await api.put<VisitorSettingsResponse>('/visitors/settings', s);
      setS(r.settings);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the settings');
    } finally { setSaving(false); }
  };
  const set = <K extends keyof VisitorSettings>(k: K, v: VisitorSettings[K]) => { setSaved(false); setS((cur) => (cur ? { ...cur, [k]: v } : cur)); };
  const num = (k: 'defaultVisitHours' | 'earlyArrivalMinutes' | 'overstayHours' | 'retentionDays') => (e: React.ChangeEvent<HTMLInputElement>) => set(k, Number(e.target.value));

  return (
    <div className="space-y-6 max-w-3xl">
      {embedded
        ? <div><Heading className="text-lg font-semibold text-slate-950 dark:text-white">Visitor settings</Heading><p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Who can invite, how the flap barriers and front desk work, and how long visitor records are kept.</p></div>
        : <PageHeader title="Visitor settings" intro="Who can invite, how the flap barriers and front desk work, and how long visitor records are kept." />}

      {loading || !s || !data ? (
        <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" /> Loading…</p>
      ) : (
        <form onSubmit={save} className="glass-card p-5 space-y-6">
          <fieldset>
            <legend className="text-sm font-semibold text-slate-950 dark:text-white">Who can invite visitors</legend>
            <p className="text-xs text-slate-500 mt-0.5">ICT Admins and School Admins can always invite.</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {data.inviterRoles.map((r) => (
                <label key={r.role} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox" className="h-4 w-4 accent-blue-600" checked={s.whoCanInvite.includes(r.role)}
                    onChange={(e) => set('whoCanInvite', e.target.checked ? [...s.whoCanInvite, r.role] : s.whoCanInvite.filter((x) => x !== r.role))}
                  />
                  {r.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input id="vs-hours" label="Default visit length (hours)" type="number" min={1} max={24} value={s.defaultVisitHours} onChange={num('defaultVisitHours')} />
            <Input id="vs-early" label="Code works this early (minutes)" type="number" min={0} max={240} value={s.earlyArrivalMinutes} onChange={num('earlyArrivalMinutes')} />
            <Input id="vs-overstay" label="Flag an overstay after (hours)" type="number" min={1} max={72} value={s.overstayHours} onChange={num('overstayHours')} />
            <Input id="vs-retention" label="Keep visitor records for (days)" type="number" min={7} max={3650} value={s.retentionDays} onChange={num('retentionDays')} />
          </div>

          {s.walkInPass !== undefined && (
            <fieldset>
              <legend className="text-sm font-semibold text-slate-950 dark:text-white">Walk-in passes</legend>
              <Toggle id="vs-walkin" label="Email walk-ins a pass for the flap barrier" help="The tablet asks for an email (optional). The visitor gets a pass on their phone at once, and the guard no longer needs to hand out a tag. Needs the flap barriers connected." checked={!!s.walkInPass} onChange={(v) => set('walkInPass', v)} />
              {s.walkInPass && (
                <div className="mt-2 space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm text-slate-700 dark:text-slate-300">A pass lasts
                      <select value={s.walkInMinutes ?? 60} onChange={(e) => set('walkInMinutes', Number(e.target.value))} className="mt-1 block w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm dark:border-white/10 dark:bg-white/5">
                        {[60, 90, 120, 180, 240].map((m) => <option key={m} value={m}>{m % 60 ? `${m / 60} hours` : m === 60 ? '1 hour (the minimum)' : `${m / 60} hours`}</option>)}
                      </select></label>
                    <Input id="vs-dayend" label="Never later than" type="time" value={s.dayEndsAt ?? '21:00'} onChange={(e) => set('dayEndsAt', e.target.value)} />
                  </div>
                  <div>
                    <p className="text-sm text-slate-700 dark:text-slate-300">Longer for these purposes</p>
                    <p className="text-xs text-slate-500">The guard picks the purpose on the tablet; the pass time follows. Nobody types a time.</p>
                    <ul className="mt-2 space-y-2">{(s.walkInPurposes ?? []).map((p, i) => (
                      <li key={i} className="flex flex-wrap items-center gap-2">
                        <input aria-label="Purpose" value={p.purpose} maxLength={60} onChange={(e) => set('walkInPurposes', (s.walkInPurposes ?? []).map((x, k) => (k === i ? { ...x, purpose: e.target.value } : x)))} className="w-48 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm dark:border-white/10 dark:bg-white/5" />
                        <select aria-label={`Pass time for ${p.purpose}`} value={p.minutes ?? ''} onChange={(e) => set('walkInPurposes', (s.walkInPurposes ?? []).map((x, k) => (k === i ? { ...x, minutes: e.target.value ? Number(e.target.value) : null } : x)))} className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm dark:border-white/10 dark:bg-white/5">
                          {[60, 120, 180, 240].map((m) => <option key={m} value={m}>{m / 60} hour{m > 60 ? 's' : ''}</option>)}<option value="">Rest of the day</option>
                        </select>
                        <button type="button" aria-label={`Remove ${p.purpose}`} onClick={() => set('walkInPurposes', (s.walkInPurposes ?? []).filter((_, k) => k !== i))} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-white/10"><X size={14} /></button>
                      </li>))}</ul>
                    {(s.walkInPurposes ?? []).length < 20 && <button type="button" className="mt-2 text-sm font-semibold text-[#004aad] hover:underline dark:text-blue-300" onClick={() => set('walkInPurposes', [...(s.walkInPurposes ?? []), { purpose: '', minutes: 120 }])}>Add a purpose</button>}
                  </div>
                  <p className="rounded-xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600 dark:bg-white/5 dark:text-slate-400">When a pass's time is up, a visitor still inside can always get out: Tcheck moves them to the exit-only access group chosen under Visitor integrations. The guard or ICT can add time on the tablet or on On site now.</p>
                </div>
              )}
            </fieldset>
          )}

          {data.staff && (
            <fieldset>
              <legend className="text-sm font-semibold text-slate-950 dark:text-white">Events team</legend>
              <p className="text-xs text-slate-500 mt-0.5">Who can create events, upload delegates, and print badges. ICT Admins and School Admins always can.</p>
              <div className="mt-3 space-y-2">
                <div className="flex flex-wrap gap-2">
                  {(s.eventTeam ?? []).map((id) => { const p = data.staff!.find((x) => x.id === id); return (
                    <span key={id} className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 py-1 pl-3 pr-1.5 text-sm text-[#004aad] ring-1 ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-200">{p?.name ?? 'Former staff member'}<button type="button" aria-label={`Remove ${p?.name ?? 'this person'}`} onClick={() => set('eventTeam', (s.eventTeam ?? []).filter((x) => x !== id))} className="rounded-full p-1 hover:bg-blue-100 dark:hover:bg-white/10"><X size={13} /></button></span>); })}
                  {(s.eventTeam ?? []).length === 0 && <span className="text-sm text-slate-500">Nobody added yet.</span>}
                </div>
                <SearchableSelect placeholder="Add someone by name" value="" onChange={(id) => { if (id && !(s.eventTeam ?? []).includes(id)) set('eventTeam', [...(s.eventTeam ?? []), id]); }}
                  options={data.staff.filter((x) => !(s.eventTeam ?? []).includes(x.id)).map((x) => ({ value: x.id, label: x.name, sublabel: x.role }))} />
              </div>
              <label className="mt-4 block text-sm text-slate-700 dark:text-slate-300">Delegates' details after an event
                <select value={s.eventRetentionDays ?? ''} onChange={(e) => set('eventRetentionDays', e.target.value ? Number(e.target.value) : null)} className="mt-1 block w-full max-w-sm rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm dark:border-white/10 dark:bg-white/5">
                  <option value="">Kept until someone deletes them</option><option value="90">Deleted after 90 days</option><option value="180">Deleted after 6 months</option><option value="365">Deleted after 1 year (recommended)</option><option value="730">Deleted after 2 years</option>
                </select>
              </label>
            </fieldset>
          )}

          <div className="divide-y divide-gray-100 dark:divide-white/5">
            <Toggle id="vs-id" label="ID number required at the gate" help="The guard can't check a walk-in in without an ID or passport number." checked={s.idRequiredAtGate} onChange={(v) => set('idRequiredAtGate', v)} />
            <Toggle id="vs-idtick" label="Guard ticks &quot;ID matches&quot; for code check-ins" help="For a visitor using their six-digit code at the tablet, Check in stays off until the guard has checked their ID against the name (every day of a multi-day pass). Turn on once your barrier tablets show the tick." checked={!!s.requireIdTickForCodes} onChange={(v) => set('requireIdTickForCodes', v)} />
            <Toggle id="vs-email" label="Email the host when their visitor arrives" help="Also shows as a notification in the dashboard and the app." checked={s.emailHostOnArrival} onChange={(v) => set('emailHostOnArrival', v)} />
          </div>

          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          <div className="flex items-center justify-end gap-3">
            {saved && <span className="flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400"><CheckCircle size={16} /> Saved</span>}
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</Button>
          </div>
        </form>
      )}
    </div>
  );
}
