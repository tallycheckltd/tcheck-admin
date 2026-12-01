import { clsx } from 'clsx';
import { Plus, Trash2 } from 'lucide-react';
import type { LearningCheckSettings } from '../../lib/learningChecks';
import { lcInput, lcMuted } from './styles';

/**
 * The school's Learning checks settings, one form for both places that edit them: Super admin →
 * tenant settings, and the School Admin's Settings → "Learning checks" card. Controlled: the
 * parent owns the value and decides when to save.
 */


export function LcSwitch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className={clsx('relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed', on ? 'bg-blue-600' : 'bg-gray-300 dark:bg-white/20')}>
      <span className={clsx('inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform mt-0.5', on ? 'translate-x-5' : 'translate-x-0.5')} />
    </button>
  );
}

function NumberField({ label, value, onChange, min, max, step = 1, suffix }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; suffix?: string }) {
  return (
    <label className="text-xs space-y-1 block">
      <span className={lcMuted}>{label}</span>
      <span className="flex items-center gap-2">
        <input type="number" min={min} max={max} step={step} className={clsx(lcInput, 'w-full')} value={Number.isFinite(value) ? value : ''}
          onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))} />
        {suffix && <span className={clsx('shrink-0', lcMuted)}>{suffix}</span>}
      </span>
    </label>
  );
}

function SwitchRow({ title, description, on, onChange }: { title: string; description: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <div><p className="text-sm font-medium text-slate-950 dark:text-white">{title}</p><p className={clsx('text-xs', lcMuted)}>{description}</p></div>
      <LcSwitch on={on} label={title} onChange={onChange} />
    </div>
  );
}

export function LearningSettingsForm({ value, onChange }: { value: LearningCheckSettings; onChange: (v: LearningCheckSettings) => void }) {
  const set = <K extends keyof LearningCheckSettings>(k: K, v: LearningCheckSettings[K]) => onChange({ ...value, [k]: v });
  const [open, close] = value.checkWindowDays;
  const typedPercent = Math.round(value.typedShare * 100);

  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-slate-950 dark:text-white">When checks go out</legend>
        <div className="grid sm:grid-cols-2 gap-3">
          <NumberField label="Opens this many days after the class (08:00)" min={1} max={14} value={open} onChange={(v) => set('checkWindowDays', [v, close])} suffix="days" />
          <NumberField label="Closes this many days after the class" min={1} max={21} value={close} onChange={(v) => set('checkWindowDays', [open, v])} suffix="days" />
          <NumberField label="If the lecturer hasn't reviewed, send anyway after" min={1} max={72} value={value.autoSendAfterHours} onChange={(v) => set('autoSendAfterHours', v)} suffix="hours" />
          <NumberField label="Sets each lecturer approves by hand before that applies (0 = from the first)" min={0} max={20} value={value.approvalsBeforeAutoSend} onChange={(v) => set('approvalsBeforeAutoSend', v)} />
          <NumberField label="Most checks per student per week" min={1} max={14} value={value.maxChecksPerStudentPerWeek} onChange={(v) => set('maxChecksPerStudentPerWeek', v)} />
          <NumberField label="Checks with one typed question" min={0} max={100} step={1} value={typedPercent} onChange={(v) => set('typedShare', Number.isFinite(v) ? v / 100 : NaN)} suffix="%" />
        </div>
      </fieldset>

      <fieldset className="divide-y divide-gray-100 dark:divide-white/5">
        <legend className="text-sm font-semibold text-slate-950 dark:text-white mb-1">For students</legend>
        <SwitchRow title="Two questions at check-out" description={'After check-out succeeds: "What changed your thinking today?" and "Anything still unclear?" Optional, anonymous to the lecturer, one tap to skip.'}
          on={value.reflectionAtCheckout} onChange={(v) => set('reflectionAtCheckout', v)} />
        <SwitchRow title="Line on the first check-in of the day" description={'"Attendance isn\'t the end. Learning is." under the check-in confirmation.'}
          on={value.checkInLine} onChange={(v) => set('checkInLine', v)} />
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-slate-950 dark:text-white">Welfare contact</legend>
        <p className={clsx('text-xs', lcMuted)}>If a typed answer shows a student in distress, the check stops, the student sees this contact, and this person gets an email. Nothing is sorted.</p>
        <div className="grid sm:grid-cols-3 gap-2">
          <input aria-label="Welfare contact name" placeholder="Name or office" className={lcInput} value={value.welfareContact.name} onChange={(e) => set('welfareContact', { ...value.welfareContact, name: e.target.value })} />
          <input aria-label="Welfare contact email" type="email" placeholder="Email" className={lcInput} value={value.welfareContact.email} onChange={(e) => set('welfareContact', { ...value.welfareContact, email: e.target.value })} />
          <input aria-label="Welfare contact phone" type="tel" placeholder="Phone" className={lcInput} value={value.welfareContact.phone} onChange={(e) => set('welfareContact', { ...value.welfareContact, phone: e.target.value })} />
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-slate-950 dark:text-white">Pauses</legend>
        <p className={clsx('text-xs', lcMuted)}>No checks open during CATs, exams or breaks.</p>
        {value.pauses.map((p, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <input aria-label={`Pause ${i + 1} name`} placeholder="CATs" className={clsx(lcInput, 'flex-1 min-w-28')} value={p.label} onChange={(e) => set('pauses', value.pauses.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <input aria-label={`Pause ${i + 1} from`} type="date" className={lcInput} value={p.from} onChange={(e) => set('pauses', value.pauses.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)))} />
            <span className={clsx('text-xs', lcMuted)}>to</span>
            <input aria-label={`Pause ${i + 1} to`} type="date" className={lcInput} value={p.to} onChange={(e) => set('pauses', value.pauses.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)))} />
            <button type="button" aria-label={`Remove pause ${i + 1}`} onClick={() => set('pauses', value.pauses.filter((_, j) => j !== i))} className="p-2 rounded-lg text-slate-500 hover:bg-gray-100 dark:hover:bg-white/10 cursor-pointer"><Trash2 size={14} /></button>
          </div>
        ))}
        <button type="button" onClick={() => set('pauses', [...value.pauses, { from: '', to: '', label: '' }])} className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"><Plus size={13} /> Add a pause</button>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-slate-950 dark:text-white">Learning evidence for leaders</legend>
        <div className="grid sm:grid-cols-2 gap-3">
          <NumberField label="Lecturers see results first; leaders after" min={0} max={336} value={value.leaderReleaseHours} onChange={(v) => set('leaderReleaseHours', v)} suffix="hours" />
          <NumberField label="Hide groups smaller than" min={2} max={50} value={value.minGroup} onChange={(v) => set('minGroup', v)} suffix="students" />
        </div>
        <p className={clsx('text-xs', lcMuted)}>No student names above the lecturer, and no lecturer comparisons anywhere.</p>
      </fieldset>
    </div>
  );
}
