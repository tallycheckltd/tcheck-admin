import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, FileText, ImagePlus, Loader2, Plus, Upload } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useApi } from '../../../hooks/useApi';
import { api } from '../../../lib/api';
import { ListSkeleton, PageHeader, Pill } from '../visitorsUi';
import { BadgePreview } from './BadgePreview';
import { ConfirmButton } from './EventPage';
import type { BadgeSettings } from './badgeLayout';
import { errText, plural, type Design, type DesignList } from './eventsApi';

interface Editing { id: string | null; name: string; settings: BadgeSettings; logo: string | null; logoChanged: boolean; templateBase64: string | null | undefined; templateName: string | null; warnings: string[]; fields: string[] }

const toBase64 = (f: File) => new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1] ?? ''); r.onerror = () => reject(new Error('The file could not be read')); r.readAsDataURL(f); });

/** Any picture as a PNG small enough to print well and upload fast (also turns WebP and SVG into something a printer file can hold). */
async function logoPng(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('That file is not a picture')); i.src = url; });
    const scale = Math.min(1, 900 / img.naturalWidth, 600 / img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((img.naturalWidth || 300) * scale)); c.height = Math.max(1, Math.round((img.naturalHeight || 150) * scale));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  } finally { URL.revokeObjectURL(url); }
}

/** Badge designs: the school's own Word name tag, or the standard badge with small changes. */
export function DesignsPage() {
  const { data, loading, error, refetch } = useApi<DesignList>('/visitor-events/designs');
  const [editing, setEditing] = useState<Editing | null>(null);
  const start = (d: Design | null) => setEditing(d && d.id
    ? { id: d.id, name: d.name, settings: d.settings, logo: d.logoDataUrl, logoChanged: false, templateBase64: undefined, templateName: d.templateName, warnings: [], fields: d.fields }
    : { id: null, name: '', settings: data!.standard.settings, logo: data!.standard.logoDataUrl, logoChanged: false, templateBase64: undefined, templateName: null, warnings: [], fields: [] });
  return (
    <div className="space-y-6">
      <Link to="/visitors/events" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 dark:hover:text-white"><ArrowLeft size={15} />Events</Link>
      <PageHeader eyebrow="Events & badges" title="Badge designs" intro="Upload the Word name tag you already use, or change the standard badge. Every event picks one." actions={!editing && data ? <Button onClick={() => start(null)}><Plus size={16} />New design</Button> : undefined} />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {loading && !data ? <ListSkeleton /> : !data ? null : editing ? (
        <Editor value={editing} setValue={setEditing} schoolLogo={data.standard.logoDataUrl} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void refetch({ silent: true }); }} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {[data.standard, ...data.designs].map((d) => (
            <section key={d.id ?? 'standard'} className="glass-card space-y-4 p-5">
              <div className="flex items-start justify-between gap-3"><div><p className="font-semibold text-slate-950 dark:text-white">{d.name}</p><p className="text-xs text-slate-500">{d.id ? (d.uses ? `Used by ${plural(d.uses, 'event')}` : 'Not used yet') : 'Used when an event picks no design'}</p></div>{d.templateName && <Pill tone="blue"><FileText size={12} />{d.templateName}</Pill>}</div>
              <BadgePreview settings={d.settings} logo={d.logoDataUrl ?? data.standard.logoDataUrl} name="Wanjiru Kariuki" role="Speaker" programme="PhD - HCM" dates="9th – 21st Feb 2026" />
              {d.id ? <div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" onClick={() => start(d)}>Change</Button><ConfirmButton label="Delete" question={d.uses ? `${plural(d.uses, 'event')} will use Standard instead. Delete?` : 'Delete this design?'} onYes={() => void api.delete(`/visitor-events/designs/${d.id}`).then(() => refetch({ silent: true })).catch(() => null)} /></div> : <Button size="sm" variant="secondary" onClick={() => start(null)}>Make a copy to change</Button>}
            </section>))}
        </div>
      )}
    </div>
  );
}

function Editor({ value: v, setValue, schoolLogo, onClose, onSaved }: { value: Editing; setValue: (e: Editing) => void; schoolLogo: string | null; onClose: () => void; onSaved: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wordRef = useRef<HTMLInputElement>(null); const logoRef = useRef<HTMLInputElement>(null);
  const s = v.settings;
  const set = <K extends keyof BadgeSettings>(k: K, x: BadgeSettings[K]) => setValue({ ...v, settings: { ...s, [k]: x } });
  const onWord = async (f: File | undefined) => {
    if (!f) return;
    setBusy('Reading the Word file…'); setError(null);
    try {
      if (f.size > 3 * 1024 * 1024) throw new Error('The Word file must be under 3 MB');
      const b64 = await toBase64(f);
      const r = await api.post<{ fields: string[]; warnings: string[]; settings: BadgeSettings; logoDataUrl: string | null }>('/visitor-events/designs/preview-template', { fileBase64: b64 });
      setValue({ ...v, name: v.name || f.name.replace(/\.docx$/i, ''), settings: r.settings, logo: r.logoDataUrl ?? v.logo, logoChanged: !!r.logoDataUrl || v.logoChanged, templateBase64: b64, templateName: f.name, warnings: r.warnings, fields: r.fields });
    } catch (e) { setError(errText(e)); } finally { setBusy(null); if (wordRef.current) wordRef.current.value = ''; }
  };
  const onLogo = async (f: File | undefined) => { if (!f) return; setError(null); try { setValue({ ...v, logo: await logoPng(f), logoChanged: true }); } catch (e) { setError(errText(e)); } finally { if (logoRef.current) logoRef.current.value = ''; } };
  const save = async () => {
    setBusy('Saving…'); setError(null);
    try {
      const body = { name: v.name, settings: s, ...(v.logoChanged ? { logoDataUrl: v.logo } : {}), ...(v.templateBase64 !== undefined ? { templateBase64: v.templateBase64, templateName: v.templateName } : {}) };
      if (v.id) await api.put(`/visitor-events/designs/${v.id}`, body); else await api.post('/visitor-events/designs', body);
      onSaved();
    } catch (e) { setError(errText(e)); } finally { setBusy(null); }
  };
  const check = (k: 'showLogo' | 'showRole' | 'showCompany' | 'showProgramme' | 'showDates', label: string) => <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300"><input type="checkbox" checked={s[k]} onChange={(e) => set(k, e.target.checked)} className="h-4 w-4 accent-blue-600" />{label}</label>;
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
      <div className="glass-card space-y-5 p-5">
        <Input label="Design name" value={v.name} maxLength={60} onChange={(e) => setValue({ ...v, name: e.target.value })} placeholder="e.g. School name tag" />
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
          <p className="text-sm font-semibold text-slate-950 dark:text-white">Your own Word name tag</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">A .docx with one table row: front on the left, back on the right. Use merge fields such as «Name», or type “Program Name:” and “Validity Date:” as you do now. Tcheck puts the QR on the right half.</p>
          <input ref={wordRef} type="file" accept=".docx" className="sr-only" aria-label="Choose a Word file" onChange={(e) => void onWord(e.target.files?.[0])} />
          <div className="mt-3 flex flex-wrap items-center gap-2"><Button size="sm" variant="secondary" disabled={!!busy} onClick={() => wordRef.current?.click()}><Upload size={14} />{v.templateName ? 'Replace the Word file' : 'Upload a Word file'}</Button>{v.templateName && <><Pill tone="blue"><FileText size={12} />{v.templateName}</Pill><button type="button" className="text-xs font-semibold text-slate-500 hover:underline" onClick={() => setValue({ ...v, templateBase64: null, templateName: null, fields: [], warnings: [] })}>Remove</button></>}</div>
          {v.templateName && v.fields.length > 0 && <p className="mt-3 text-sm text-emerald-800 dark:text-emerald-300">Fields found: {v.fields.join(', ')}. Back side: the QR goes here.</p>}
          {v.warnings.map((w) => <p key={w} className="mt-1 text-xs text-amber-800 dark:text-amber-300">{w}</p>)}
        </div>
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {check('showLogo', 'Logo')}{check('showRole', 'Role, for those who have one')}{check('showProgramme', 'Programme line')}{check('showCompany', 'Company')}{check('showDates', 'Date line')}
          <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300"><input type="checkbox" checked={!!s.barColor} onChange={(e) => set('barColor', e.target.checked ? '#A4343A' : null)} className="h-4 w-4 accent-blue-600" />Colour bar{s.barColor && <input type="color" aria-label="Bar colour" value={s.barColor} onChange={(e) => set('barColor', e.target.value.toUpperCase())} className="h-7 w-10 cursor-pointer rounded border border-slate-200" />}</label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Text before the programme" value={s.programmeLabel} maxLength={40} onChange={(e) => set('programmeLabel', e.target.value)} /><Input label="Text before the dates" value={s.datesLabel} maxLength={40} onChange={(e) => set('datesLabel', e.target.value)} />
          <label className="space-y-1 text-sm font-medium text-gray-700 dark:text-gray-300">Name size: {s.nameSize}<input type="range" min={16} max={34} step={1} value={s.nameSize} onChange={(e) => set('nameSize', Number(e.target.value))} className="w-full accent-blue-600" /></label>
          <label className="flex items-center gap-3 text-sm font-medium text-gray-700 dark:text-gray-300">Name colour<input type="color" value={s.nameColor} onChange={(e) => set('nameColor', e.target.value.toUpperCase())} className="h-8 w-12 cursor-pointer rounded border border-slate-200" /></label>
        </div>
        <div className="flex flex-wrap items-center gap-2"><input ref={logoRef} type="file" accept="image/*" className="sr-only" aria-label="Choose a logo" onChange={(e) => void onLogo(e.target.files?.[0])} /><Button size="sm" variant="secondary" onClick={() => logoRef.current?.click()}><ImagePlus size={14} />{v.logo ? 'Change the logo' : 'Add a logo'}</Button>{v.logo && v.logo !== schoolLogo && schoolLogo && <button type="button" className="text-xs font-semibold text-slate-500 hover:underline" onClick={() => setValue({ ...v, logo: schoolLogo, logoChanged: true })}>Use the school's logo</button>}</div>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex items-center justify-end gap-3">{busy && <span className="flex items-center gap-2 text-sm text-slate-500" role="status"><Loader2 size={15} className="animate-spin" />{busy}</span>}<Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!!busy || v.name.trim().length < 2} onClick={() => void save()}>Save design</Button></div>
      </div>
      <aside className="space-y-4"><p className="text-sm font-medium text-slate-700 dark:text-slate-300">Preview</p>
        <BadgePreview settings={s} logo={v.logo} name="Wanjiru Kariuki" programme="PhD - HCM" dates="9th – 21st Feb 2026" />
        <BadgePreview settings={s} logo={v.logo} name="Prof. Emmanuel Kiprotich Cheruiyot-Barasa" role="Keynote speaker" company="Example Holdings" programme="Executive Leadership Programme" dates="28th Feb – 2nd Mar 2026" />
        <p className="text-xs text-slate-500">A short name, and a long one with a role. The QR is an example.</p></aside>
    </div>
  );
}
