import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Loader2 } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useApi } from '../../../hooks/useApi';
import { api } from '../../../lib/api';
import { PageHeader } from '../visitorsUi';
import { AddDelegates } from './AddDelegates';
import { DeliverCards, EmailDialog, PrintDialog } from './Deliver';
import { EventForm } from './EventForm';
import { bodyOf, newDraft, type EventDraft } from './eventDraft';
import type { DesignList, EventDetail, EventOptions, VisitorEvent } from './eventsApi';

const STEPS = ['Event', 'Add delegates', 'Check the list', 'Create passes', 'Print and email'];

/** A new event in five steps: event → list → check → create → deliver. */
export function NewEventPage() {
  const navigate = useNavigate();
  const { data: options, error } = useApi<EventOptions>('/visitor-events/options');
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [event, setEvent] = useState<VisitorEvent | null>(null);
  const [step, setStep] = useState(0);
  const [sub, setSub] = useState('add');
  const [dialog, setDialog] = useState<'print' | 'email' | null>(null);
  const detail = useApi<EventDetail>(step === 4 && event ? `/visitor-events/${event.id}` : null, { refetchIntervalMs: 3000 });
  // A school that saved its own badge design (its Word name tag) gets it by default.
  const designs = useApi<DesignList>('/visitor-events/designs');
  const first = designs.data?.designs[0]?.id ?? '';
  const d = draft ?? (options && designs.data ? { ...newDraft(options), designId: first } : null);
  const current = detail.data?.event ?? event;

  const create = async () => {
    if (!d) return;
    // Back from step 2 and changed something: the same event, not a second one.
    const e = event ? await api.put<VisitorEvent>(`/visitor-events/${event.id}`, bodyOf(d)) : await api.post<VisitorEvent>('/visitor-events', bodyOf(d));
    setEvent(e); setDraft(d); setStep(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Events & badges" title={event ? event.name : 'New event'} actions={event && step < 4 ? <Button variant="ghost" onClick={() => navigate(`/visitors/events/${event.id}`)}>Finish later</Button> : undefined} />
      <ol className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? 'step' : undefined} className={`flex items-center gap-2 text-sm ${i === step ? 'font-semibold text-slate-950 dark:text-white' : i < step ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-400'}`}>
            <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${i < step ? 'bg-emerald-500 text-white' : i === step ? 'bg-[#004aad] text-white' : 'bg-slate-200 text-slate-500 dark:bg-white/10'}`}>{i < step ? <Check size={13} /> : i + 1}</span>{s}
          </li>))}
      </ol>
      {error && <p role="alert" className="text-sm text-red-600">{error} <Link className="underline" to="/visitors/events">Back to events</Link></p>}
      {!options || !d ? (!error && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" />Loading…</p>) : step === 0 ? (
        <EventForm draft={d} setDraft={setDraft} options={options} submitLabel={event ? 'Save and continue' : 'Create event and continue'} onSubmit={create} />
      ) : step < 4 && event ? (
        <>
          <AddDelegates eventId={event.id} options={options} onStep={(s) => { setSub(s); setStep(s === 'check' ? 2 : 1); }} onDone={() => setStep(4)} />
          {step === 1 && sub === 'add' && <Button variant="ghost" onClick={() => setStep(0)}>Back to the event</Button>}
        </>
      ) : current ? (
        <div className="max-w-4xl space-y-6">
          <DeliverCards event={current} barrierOn={options.barrier.on} onPrint={() => setDialog('print')} onEmail={() => setDialog('email')} />
          <div className="flex justify-end"><Button onClick={() => navigate(`/visitors/events/${current.id}`)}>Go to the delegate list</Button></div>
          {dialog === 'print' && <PrintDialog event={current} open onClose={() => setDialog(null)} onPrinted={() => void detail.refetch({ silent: true })} />}
          {dialog === 'email' && <EmailDialog event={current} open onClose={() => setDialog(null)} onSent={() => void detail.refetch({ silent: true })} />}
        </div>
      ) : null}
    </div>
  );
}
