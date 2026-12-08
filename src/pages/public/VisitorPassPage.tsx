import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, Loader2, Smartphone, UserRound, XCircle } from 'lucide-react';
import { API_BASE } from '../../lib/apiBase';

/**
 * Visitors (2026-11-13) — the visitor's pass: the link in their invitation email, on the visitor
 * address (visit.…/TCV…) or the dashboard's /pass/TCV…. No sign-in: the random token is the
 * credential, and no phone, ID or email is ever shown. Built for a phone at the gate: the
 * status, who invited them and exactly when the pass works, the QR and the code. The guard records
 * ID details at the gate.
 *
 * Gate access (2026-11-20): the pass opens on ONE phone — the first that opens the link — and a
 * forwarded link shows nothing on another. The QR is not the link: it is today's code, fetched from
 * /activate only inside the visit window, and shown once the barrier has it. It stops working when
 * the visitor scans out. The device key is kept in this browser (and an HttpOnly cookie).
 *
 * 2026-11-21: loading the page never locks it. The visitor taps "Open my pass" (POST /open), so an
 * email link scanner (Microsoft Safe Links, Gmail) that loads the page can't take the pass first.
 *
 * 2026-11-22: one tap from the email. On a phone the pass opens by itself as soon as the page is
 * actually on screen (link scanners run as desktop or headless browsers, so they never qualify).
 *
 * 2026-11-29: only a phone or tablet can own a pass; the server decides which this is (passDeviceKind)
 * and a computer never locks it. There the page shows the visit and a QR of its own address for the
 * phone's camera, with no gate QR and no code.
 */

type Status = 'VALID' | 'NOT_YET_VALID' | 'USED' | 'EXPIRED' | 'CANCELLED';
interface Pass {
  schoolName: string;
  logoUrl: string | null;
  guestFirstName: string;
  hostName: string | null;
  hostTitle: string | null;
  purpose: string | null;
  validFrom: string;
  validUntil: string;
  opensAt: string;
  code: string | null;
  status: Status;
  multiDay?: boolean;
  /** The barrier reads QR codes at this school (BioStar link on). */
  barrier: boolean;
  /** Inside the window on the bound phone: ask /activate for today's QR. */
  canActivate: boolean;
  /** Before the window on the day: stage the code so the flap barrier already has it on arrival. */
  canStage?: boolean;
  onSite?: boolean;
  /** Not on any phone yet: the visitor taps "Open my pass" to lock it to this one. */
  needsOpen?: boolean;
  /** The server sees a computer: show how to open the pass on a phone, and nothing that opens a gate. */
  computer?: boolean;
  deviceKey?: string;
  /** A conference delegate's pass (2026-11-29): the same QR as the printed badge, on any device, never locked. */
  event?: { name: string; programme: string; days: string[]; dayStart: string; dayEnd: string; badgeNumber: number | null; role: string | null; guestName: string; qr: string | null; openNow: boolean; nextOpensAt: string | null };
}
interface Credential { value: string; state: 'PENDING' | 'LIVE'; validUntil: string }

/**
 * A real phone in someone's hand: touch screen, coarse pointer, a mobile browser, and not an automated
 * browser. Email link scanners run as desktop or headless browsers, so they never pass this.
 */
function isLikelyPhone(): boolean {
  try {
    const nav = navigator as Navigator & { webdriver?: boolean };
    if (nav.webdriver) return false;
    const touch = (nav.maxTouchPoints ?? 0) > 0 && window.matchMedia('(pointer: coarse)').matches;
    const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent) || (nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1);
    return touch && mobileUa;
  } catch {
    return false;
  }
}

const keyName = (token: string) => `tcpd:${token}`;
const readKey = (token: string) => { try { return localStorage.getItem(keyName(token)); } catch { return null; } };
const saveKey = (token: string, key: string) => { try { localStorage.setItem(keyName(token), key); } catch { /* private mode: the cookie still holds it */ } };

const STATUS: Record<Status, { label: string; note: string; icon: typeof CheckCircle2; tone: string }> = {
  VALID: { label: 'Valid now', note: 'Scan the QR at the flap barrier, or give the code and your ID to the guard.', icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20 dark:bg-emerald-500/15 dark:text-emerald-300' },
  NOT_YET_VALID: { label: 'Not yet valid', note: 'Your pass starts working shortly before your visit.', icon: Clock, tone: 'bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-300' },
  USED: { label: 'Used', note: 'You were checked in with this pass. Each pass works for one visit.', icon: CheckCircle2, tone: 'bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-white/10 dark:text-slate-300' },
  EXPIRED: { label: 'Expired', note: 'This visit is over. Ask the person who invited you for a new invitation.', icon: XCircle, tone: 'bg-rose-50 text-rose-800 ring-rose-600/20 dark:bg-red-500/15 dark:text-red-300' },
  CANCELLED: { label: 'Cancelled', note: 'The person who invited you cancelled this visit.', icon: XCircle, tone: 'bg-rose-50 text-rose-800 ring-rose-600/20 dark:bg-red-500/15 dark:text-red-300' },
};

function when(from: string, until: string) {
  const d = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const t = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  const same = new Date(from).toDateString() === new Date(until).toDateString();
  return { day: same ? d(from) : `${d(from)} – ${d(until)}`, time: `${t(from)} – ${t(until)}`, ends: `${same ? '' : `${d(until)}, `}${t(until)}` };
}

function eventNote(p: Pass): string {
  const e = p.event!;
  if (p.status === 'CANCELLED') return 'This pass no longer works. Ask the events team if that is unexpected.';
  if (p.status === 'EXPIRED' || p.status === 'USED') return `${e.name} is over. Thank you for coming.`;
  return `${e.name}. Come and go between ${e.dayStart} and ${e.dayEnd} on the event days.`;
}

/**
 * The QR a gate reader scans (2026-12-08, after a real BioStation 3, which reads QR with its face camera at
 * 30–100 cm): as large as the card allows; error correction L, so a 23-character code fits the smallest
 * grid (21×21 instead of 25×25 at M) and each square is bigger; the standard 4-square white border that
 * readers need to find the code; black on white in dark mode too. The screen stays on while it shows.
 */
export function ScanQr({ value, title }: { value: string; title: string }) {
  useEffect(() => {
    type Lock = { release: () => Promise<void> };
    const nav = navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<Lock> } };
    if (!nav.wakeLock) return undefined;
    let lock: Lock | null = null; let gone = false;
    // The browser drops the lock when the page is hidden: ask again when it is back on screen.
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      nav.wakeLock!.request('screen').then((l) => { if (gone) void l.release().catch(() => null); else lock = l; }).catch(() => null);
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => { gone = true; document.removeEventListener('visibilitychange', ask); void lock?.release().catch(() => null); };
  }, []);
  return (
    <>
      <div className="mx-auto w-full max-w-[300px] overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
        <QRCodeSVG value={value} size={300} level="L" marginSize={4} bgColor="#FFFFFF" fgColor="#000000" title={title} style={{ display: 'block', width: '100%', height: 'auto' }} />
      </div>
      <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">Turn your screen brightness up, then hold your phone still about 30 cm (an arm's length) from the reader's camera.</p>
    </>
  );
}

export function VisitorPassPage() {
  const { qrToken } = useParams();
  const [pass, setPass] = useState<Pass | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [otherPhone, setOtherPhone] = useState(false);
  const [cred, setCred] = useState<Credential | null>(null);
  const [credError, setCredError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  // The page's clock: a pass left open before its window flips to the QR at the opening time.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);

  // This phone's key for the pass, kept in memory too: the page's own requests never depend on the
  // browser keeping storage (2026-12-08: a phone was refused as "another phone" 2 s after opening).
  const keyRef = useRef<string | null>(null);
  const keep = useCallback((key: string | undefined) => {
    if (!key || !qrToken) return;
    keyRef.current = key;
    saveKey(qrToken, key);
  }, [qrToken]);
  const headers = useCallback((): Record<string, string> => {
    const k = keyRef.current ?? (qrToken ? readKey(qrToken) : null);
    // Safari on an iPad calls itself a Mac; its touch points are the only way to tell them apart.
    const touch = { 'X-Pass-Touch': String(navigator.maxTouchPoints ?? 0) };
    return k ? { ...touch, 'X-Pass-Device': k } : touch;
  }, [qrToken]);

  const load = useCallback(() => {
    if (!qrToken) return;
    fetch(`${API_BASE}/public/visitor-pass/${encodeURIComponent(qrToken)}`, { cache: 'no-store', credentials: 'include', headers: headers() })
      .then(async (r) => {
        if (r.status === 404) throw new Error('We couldn’t find this pass. Check that you opened the full link from your email.');
        if (r.status === 409) { setOtherPhone(true); return; }
        if (!r.ok) throw new Error('This pass can’t be shown right now. Please try again in a moment.');
        const p = await r.json() as Pass;
        keep(p.deviceKey);
        setPass(p);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'This pass can’t be shown right now.'));
  }, [qrToken, headers, keep]);
  useEffect(() => { load(); }, [load]);
  // Locks the pass to this phone. Only on a tap: email link scanners load pages but never tap.
  const openHere = useCallback(() => {
    if (!qrToken) return;
    setOpening(true);
    fetch(`${API_BASE}/public/visitor-pass/${encodeURIComponent(qrToken)}/open`, { method: 'POST', cache: 'no-store', credentials: 'include', headers: { 'Content-Type': 'application/json', ...headers() }, body: '{}' })
      .then(async (r) => {
        if (r.status === 409) { setOtherPhone(true); return; }
        if (!r.ok) throw new Error('This pass can’t be opened right now. Please try again in a moment.');
        const p = await r.json() as Pass;
        keep(p.deviceKey);
        setPass(p);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'This pass can’t be opened right now.'))
      .finally(() => setOpening(false));
  }, [qrToken, headers, keep]);
  // One tap from the email: on a phone, open the pass as soon as the page is really on screen.
  const [phone] = useState(isLikelyPhone);
  const [autoTried, setAutoTried] = useState(false);
  const needsOpen = !!pass?.needsOpen && !pass.computer && (pass.status === 'VALID' || pass.status === 'NOT_YET_VALID');
  useEffect(() => {
    if (!needsOpen || !phone || autoTried) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Only once the page is really on screen (not a prerender or a background tab).
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (document.visibilityState !== 'visible') return;
        setAutoTried(true);
        openHere();
      }, 300);
    };
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => { document.removeEventListener('visibilitychange', schedule); if (timer) clearTimeout(timer); };
  }, [needsOpen, phone, autoTried, openHere]);

  // Opened early on the day: stage the code quietly (no QR yet), so the first scan at the flap barrier is instant.
  useEffect(() => {
    if (!qrToken || !pass?.canStage) return;
    void fetch(`${API_BASE}/public/visitor-pass/${encodeURIComponent(qrToken)}/activate`, { method: 'POST', cache: 'no-store', credentials: 'include', headers: { 'Content-Type': 'application/json', ...headers() }, body: '{}' }).catch(() => null);
  }, [qrToken, pass?.canStage, headers]);
  const opensAtMs = pass ? new Date(pass.opensAt).getTime() : null;
  const waiting = !!pass && !pass.event && !pass.needsOpen && !pass.computer && !pass.canActivate && pass.barrier && pass.status !== 'USED' && pass.status !== 'EXPIRED' && pass.status !== 'CANCELLED';
  useEffect(() => { if (waiting && opensAtMs && now >= opensAtMs) load(); }, [waiting, opensAtMs, now, load]);

  // Inside the window: today's QR. Poll quickly until the barrier has it, then every minute (a code
  // that was used or rotated is replaced; scanning out ends it).
  useEffect(() => {
    if (!qrToken || !pass?.canActivate) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    // This page already got its QR once: a single "open on another phone" is checked again before the
    // visitor is told so (a phone standing at the barrier must not lose its pass to a hiccup).
    let shown = false; let recheck = true;
    const tick = async () => {
      try {
        const r = await fetch(`${API_BASE}/public/visitor-pass/${encodeURIComponent(qrToken)}/activate`, { method: 'POST', cache: 'no-store', credentials: 'include', headers: { 'Content-Type': 'application/json', ...headers() }, body: '{}' });
        const body = await r.json().catch(() => ({}));
        if (r.status === 409 && body.code === 'PASS_ALREADY_OPEN') {
          if (shown && recheck && !stop) { recheck = false; timer = setTimeout(tick, 1500); return; }
          setOtherPhone(true); return;
        }
        if (r.ok) { shown = true; recheck = true; }
        if (!r.ok) { setCredError(body.error ?? 'Your QR can’t be shown right now. Give the code to the guard.'); setCred(null); return; }
        setCredError(null);
        setCred(body.credential);
        if (!stop) timer = setTimeout(tick, body.credential?.state === 'LIVE' ? 60_000 : 2000);
      } catch {
        if (!stop) timer = setTimeout(tick, 5000);
      }
    };
    void tick();
    // A pass page left open re-reads its status (used, expired) every few minutes.
    const refresh = setInterval(load, 5 * 60_000);
    return () => { stop = true; clearTimeout(timer); clearInterval(refresh); };
  }, [qrToken, pass?.canActivate, headers, load]);

  // A conference pass stays right through the day: in or out, the hours, and a reprinted badge's new QR.
  const isEvent = !!pass?.event;
  useEffect(() => { if (!isEvent) return undefined; const t = setInterval(load, 60_000); return () => clearInterval(t); }, [isEvent, load]);

  const status = pass ? STATUS[pass.status] : null;
  const live = pass?.status === 'VALID' || pass?.status === 'NOT_YET_VALID';
  const w = pass ? when(pass.validFrom, pass.validUntil) : null;
  const opensAt = pass ? new Date(pass.opensAt) : null;
  const beforeWindow = !!opensAt && opensAt.getTime() > now;

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 px-4 py-6 sm:py-12 flex justify-center">
      <div className="w-full max-w-sm space-y-4">
        {error && (
          <div className="rounded-3xl bg-white dark:bg-slate-900 p-8 shadow-xl text-center">
            <AlertTriangle size={32} className="mx-auto text-amber-500" />
            <p className="mt-4 text-sm text-slate-700 dark:text-slate-300">{error}</p>
          </div>
        )}
        {otherPhone && (
          <div className="rounded-3xl bg-white dark:bg-slate-900 p-8 shadow-xl text-center" role="alert">
            <Smartphone size={32} className="mx-auto text-amber-500" />
            <h1 className="mt-4 text-lg font-semibold text-slate-950 dark:text-white">This pass is open on another phone</h1>
            <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">A visitor pass works on one phone only. If you changed phone, ask the person who invited you to reset it, then open the link again.</p>
          </div>
        )}
        {!error && !pass && !otherPhone && <p className="flex items-center justify-center gap-2 pt-20 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" /> Loading your pass…</p>}

        {pass && status && w && !otherPhone && (
          <>
            <div className="overflow-hidden rounded-3xl bg-white dark:bg-slate-900 shadow-xl">
              <div className="flex items-center gap-3 px-6 pt-6">
                {pass.logoUrl && <img src={`${API_BASE}${pass.logoUrl}`} alt="" className="h-10 w-10 rounded-xl object-contain bg-white" />}
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-[0.14em] text-slate-500">{pass.event ? 'Event pass' : 'Visitor pass'}</p>
                  <p className="truncate font-semibold text-slate-950 dark:text-white">{pass.schoolName}</p>
                </div>
              </div>
              <h1 className="px-6 pt-5 text-2xl font-bold text-slate-950 dark:text-white">Hi {pass.guestFirstName}</h1>

              <div className={`mx-6 mt-4 flex items-start gap-3 rounded-2xl px-4 py-3 ring-1 ${status.tone}`} role="status">
                <status.icon size={22} className="mt-0.5 shrink-0" />
                <div><p className="font-semibold">{pass.event && pass.status === 'VALID' && !pass.event.openNow ? 'Between event hours' : pass.event && pass.status === 'USED' ? 'Over' : status.label}</p><p className="text-sm opacity-90">{pass.event ? eventNote(pass) : live && pass.needsOpen ? 'Open it on this phone to use it.' : pass.status === 'VALID' && pass.computer ? 'Open it on your phone to use it.' : pass.status === 'VALID' && !pass.barrier ? 'Give the code below and your ID to the guard.' : status.note}</p></div>
              </div>

              {live && pass.needsOpen && (
                <div className="px-6 pt-6 text-center">
                  {opening || (phone && !autoTried)
                    ? <p className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" />Opening your pass on this phone…</p>
                    : (
                      <button type="button" onClick={openHere}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#004aad] px-6 py-3.5 text-base font-semibold text-white shadow-sm hover:bg-[#003d8f]">
                        <Smartphone size={18} /> Open my pass
                      </button>
                    )}
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Your pass works on this phone only.</p>
                </div>
              )}
              {live && pass.event && (
                <div className="px-6 pt-6 text-center">
                  {pass.barrier && pass.event.qr && (
                    <>
                      <ScanQr value={pass.event.qr} title="Event pass QR code" />
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{pass.event.openNow ? (pass.onSite ? 'Scan it at the exit flap barrier on your way out, and again when you come back.' : 'Scan this at the flap barrier.') : pass.event.nextOpensAt ? `It opens the flap barrier from ${new Date(pass.event.nextOpensAt).toLocaleString(undefined, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.` : ''}</p>
                      <p className="text-sm text-slate-600 dark:text-slate-400">Your printed badge carries the same QR.</p>
                    </>
                  )}
                  {pass.code && (
                    <>
                      <p className="mt-5 text-xs uppercase tracking-[0.14em] text-slate-500">{pass.barrier ? 'If a scan fails, give the desk this code' : 'Give this code at the registration desk'}</p>
                      <p className="mt-1 font-mono text-4xl font-bold tracking-[0.25em] text-slate-950 dark:text-white tabular-nums" aria-label={`Desk code ${pass.code.split('').join(' ')}`}>{pass.code}</p>
                    </>
                  )}
                  <p className="mt-4 text-sm font-medium text-slate-700 dark:text-slate-300">{pass.event.guestName}{pass.event.role ? ` · ${pass.event.role}` : ''} · Badge {String(pass.event.badgeNumber ?? 0).padStart(4, '0')}</p>
                </div>
              )}
              {live && pass.computer && (
                <div className="px-6 pt-6 text-center">
                  <p className="font-semibold text-slate-950 dark:text-white">Open your pass on your phone</p>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Scan this with your phone camera. You will need your phone at the entrance, and the pass stays on the phone that opens it.</p>
                  <div className="mx-auto mt-4 inline-block rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                    <QRCodeSVG value={window.location.href} size={192} level="M" marginSize={0} title="Open this pass on your phone" />
                  </div>
                  <p className="mt-3 text-xs text-slate-500">This code opens the page on your phone. It does not open the flap barrier.</p>
                </div>
              )}
              {live && !pass.needsOpen && !pass.computer && !pass.event && (
                <div className="px-6 pt-6 text-center">
                  {pass.barrier && beforeWindow && opensAt && (
                    <div className="rounded-2xl bg-slate-50 px-4 py-6 dark:bg-white/5">
                      <Clock size={28} className="mx-auto text-slate-400" />
                      <p className="mt-2 font-semibold text-slate-950 dark:text-white">Your QR opens at {opensAt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</p>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{opensAt.toDateString() === new Date().toDateString() ? 'today' : opensAt.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}. Open this page again then.</p>
                    </div>
                  )}
                  {pass.canActivate && cred?.state === 'LIVE' && (
                    <>
                      <ScanQr value={cred.value} title="Visitor pass QR code" />
                      <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{pass.onSite ? 'Scan it at the exit flap barrier on your way out.' : 'Scan this at the flap barrier.'} It works for you only, today.</p>
                    </>
                  )}
                  {pass.canActivate && cred?.state === 'PENDING' && <p className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" />Getting your QR ready at the flap barrier…</p>}
                  {pass.canActivate && !cred && !credError && <p className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" />Loading your QR…</p>}
                  {credError && <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{credError}</p>}
                  {pass.code && (
                    <>
                      <p className="mt-5 text-xs uppercase tracking-[0.14em] text-slate-500">{pass.barrier ? 'Or give this code and your ID to the guard' : 'Your code — give it and your ID to the guard'}</p>
                      <p className="mt-1 font-mono text-4xl font-bold tracking-[0.25em] text-slate-950 dark:text-white tabular-nums" aria-label={`Visitor code ${pass.code.split('').join(' ')}`}>{pass.code}</p>
                    </>
                  )}
                </div>
              )}

              <div className="mx-6 my-6 space-y-4 border-t border-slate-100 pt-5 dark:border-white/10">
                {pass.hostName && (
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300"><UserRound size={18} /></span>
                    <div><p className="text-xs uppercase tracking-wide text-slate-500">{pass.event ? 'Hosted by' : 'Invited by'}</p>
                      <p className="font-semibold text-slate-950 dark:text-white">{pass.hostName}</p>
                      {(pass.hostTitle || pass.purpose) && <p className="text-sm text-slate-600 dark:text-slate-400">{[pass.hostTitle, pass.purpose].filter(Boolean).join(' · ')}</p>}</div>
                  </div>
                )}
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"><CalendarClock size={18} /></span>
                  <div><p className="text-xs uppercase tracking-wide text-slate-500">Valid only</p>
                    <p className="font-semibold text-slate-950 dark:text-white">{w.day}</p>
                    <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">{pass.event ? `${pass.event.dayStart} – ${pass.event.dayEnd} each day` : w.time} · {pass.status === 'EXPIRED' ? 'expired' : `expires ${w.ends}`}</p>
                    {pass.multiDay && live && !pass.event && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Come and go as needed between these dates — show this pass each time you arrive.</p>}</div>
                </div>
              </div>
            </div>

            <p className="text-center text-xs text-slate-500">Powered by Tcheck</p>
          </>
        )}
      </div>
    </div>
  );
}
