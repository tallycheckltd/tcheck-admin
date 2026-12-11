import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApi, useMutation } from '../../hooks/useApi';
import { api } from '../../lib/api';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ArrowLeft, Mail, School, BookOpen, Calendar, TrendingUp, Fingerprint, Download, Table2, Smartphone, ShieldAlert, RefreshCw, CheckCircle2, XCircle, FileText, ScanEye, Globe2, Briefcase, Building2, Cake, IdCard, ShieldCheck, KeyRound, Network, Link2, AlertTriangle, FileCheck, Camera, MessageSquare, Users } from 'lucide-react';
import type { UserDetail, DeviceChangeReason } from '../../types';
import { formatCheckInType } from '../../utils/checkInTypeLabel';
import { exportStudentReportPdf } from '../../lib/adminPdfExport';
import { downloadCsv } from '../../lib/csv';
import { CareTeamCard } from '../../components/academics/CareTeamCard';
import { StudentAttendanceAnalytics } from '../../components/academics/StudentAttendanceAnalytics';
import { useAuth } from '../../context/AuthContext';
import { AvatarImg } from '../../components/AvatarImg';

const statusColor = { PENDING: 'yellow' as const, APPROVED: 'green' as const, REJECTED: 'red' as const, DEACTIVATED: 'gray' as const, DELETED: 'gray' as const };

const REASON_LABEL: Record<DeviceChangeReason, string> = {
  LOST_PHONE: 'Lost phone',
  NEW_PHONE: 'Upgraded phone',
  DAMAGED: 'Phone damaged',
  STOLEN: 'Phone stolen',
  OTHER: 'Other',
};

interface HistoryRecord {
  id: string;
  checkInAt: string;
  checkOutAt: string | null;
  checkInType: string;
  status: string;
  class: { title: string; room: string | null; course: { name: string; code: string } } | null;
  verification: { deviceId: string | null; deviceModel: string | null; deviceOSVersion: string | null; verificationMethod: string | null } | null;
  termId: string | null;
  termName: string | null;
}

interface HistoryResponse {
  records: HistoryRecord[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export function UserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user: viewer } = useAuth();
  const { data: user, refetch } = useApi<UserDetail>(id ? `/users/${id}` : null);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [expandedTerms, setExpandedTerms] = useState<Set<string>>(new Set());
  const [reportExporting, setReportExporting] = useState<'pdf' | 'csv' | null>(null);
  const { mutate: resetBiometricLock, loading: resettingBiometricLock } = useMutation('post');
  const { mutate: verifyDevice, loading: verifyingDevice } = useMutation('post');
  const { mutate: resetDevice, loading: resettingDevice } = useMutation('delete');
  const { mutate: patchCanInvigilate, loading: togglingInvigilate } = useMutation('patch');

  const handleToggleCanInvigilate = async () => {
    if (!id || !user) return;
    await patchCanInvigilate(`/users/${id}/can-invigilate`, { canInvigilate: !user.canInvigilate });
    refetch();
  };

  const handleResetBiometricLock = async () => {
    if (!id) return;
    if (!confirm("Reset this student's biometric lock? They'll need to re-verify with Face ID/Touch ID (or another supported method) on their next check-in.")) return;
    await resetBiometricLock(`/auth/biometric-lock/reset/${id}`);
    refetch();
  };

  const handleApproveDevice = async () => {
    if (!id || !user) return;
    const msg = user.boundDeviceModel
      ? `Approve the switch from ${user.boundDeviceModel} to ${user.pendingDeviceModel} for ${user.firstName}?`
      : `Approve ${user.pendingDeviceModel} as ${user.firstName}'s bound device?`;
    if (!confirm(msg)) return;
    try {
      await verifyDevice(`/devices/verify/${id}`);
      refetch();
    } catch {
      alert('Failed to approve device');
    }
  };

  const handleDenyDevice = async () => {
    if (!id) return;
    if (!confirm('Deny this device-change request? The student stays bound to their current device.')) return;
    try {
      await resetDevice(`/devices/${id}`);
      refetch();
    } catch {
      alert('Failed to deny request');
    }
  };

  const handleResetDeviceBinding = async () => {
    if (!id || !user) return;
    if (!confirm(`Warning: This clears ${user.firstName}'s device binding entirely. They'll need to register a new device on next login. Continue?`)) return;
    try {
      await resetDevice(`/devices/${id}`);
      refetch();
    } catch {
      alert('Failed to reset device');
    }
  };

  /** Reports engine: specific-student report — fetches the student's FULL history (not just the
   * page currently loaded on screen) so the export is complete, not just what's been scrolled to. */
  const fetchFullHistory = async (): Promise<HistoryRecord[]> => {
    if (!id) return [];
    const res = await api.get<HistoryResponse>(`/users/${id}/attendance-history?page=1&pageSize=1000`);
    return res.records;
  };

  const handleExportStudentReportPdf = async () => {
    if (!id || !user) return;
    setReportExporting('pdf');
    try {
      const fullHistory = await fetchFullHistory();
      await exportStudentReportPdf(user, fullHistory, `tcheck-student-${user.studentId ?? user.id}`);
    } finally {
      setReportExporting(null);
    }
  };

  const handleExportStudentReportCsv = async () => {
    if (!id || !user) return;
    setReportExporting('csv');
    try {
      const fullHistory = await fetchFullHistory();
      downloadCsv(
        `tcheck-student-${user.studentId ?? user.id}.csv`,
        ['Term', 'Course', 'Class', 'Timestamp', 'Room', 'Type', 'Status'],
        fullHistory.map((h) => [
          h.termName ?? '',
          h.class?.course?.name ?? '',
          h.class?.title ?? '',
          h.checkInAt,
          h.class?.room ?? '',
          h.checkInType,
          h.status,
        ]),
      );
    } finally {
      setReportExporting(null);
    }
  };

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    // Fetched whole (not paginated) so the Term -> Course accordion below can group correctly —
    // a "Load more" list would risk showing a partial, misleading term bucket. Multi-year history
    // stays manageable because only the most recent term renders expanded by default (see below).
    api.get<HistoryResponse>(`/users/${id}/attendance-history?page=1&pageSize=2000`).then((res) => {
      if (cancelled) return;
      setHistory(res.records);
      const firstTermKey = res.records[0]?.termId ?? res.records[0]?.termName ?? 'unassigned';
      setExpandedTerms(res.records.length > 0 ? new Set([firstTermKey]) : new Set());
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const toggleTerm = (termKey: string) => {
    setExpandedTerms((prev) => {
      const next = new Set(prev);
      if (next.has(termKey)) next.delete(termKey); else next.add(termKey);
      return next;
    });
  };

  const historyByTerm = (() => {
    const groups: { termKey: string; termName: string; courses: { courseKey: string; courseName: string; records: HistoryRecord[] }[] }[] = [];
    const termIndex = new Map<string, number>();
    for (const rec of history) {
      const termKey = rec.termId ?? rec.termName ?? 'unassigned';
      const termName = rec.termName ?? 'No term assigned';
      let ti = termIndex.get(termKey);
      if (ti === undefined) {
        ti = groups.length;
        termIndex.set(termKey, ti);
        groups.push({ termKey, termName, courses: [] });
      }
      const group = groups[ti];
      const courseKey = rec.class?.course?.code ?? rec.class?.course?.name ?? 'unknown';
      let course = group.courses.find((c) => c.courseKey === courseKey);
      if (!course) {
        course = { courseKey, courseName: rec.class?.course?.name ?? 'Unknown course', records: [] };
        group.courses.push(course);
      }
      course.records.push(rec);
    }
    return groups;
  })();

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const overallAttendance = user.courseStats?.length
    ? Math.round(user.courseStats.reduce((sum, c) => sum + c.percentage, 0) / user.courseStats.length)
    : 0;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-sm text-slate-600 hover:text-gray-700 dark:hover:text-gray-300 transition-colors cursor-pointer">
          <ArrowLeft size={16} /> Back to Users
        </button>
        {user.role === 'STUDENT' && (
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => void handleExportStudentReportPdf()} disabled={reportExporting !== null}>
              <Download size={14} className="mr-1.5" /> {reportExporting === 'pdf' ? 'Building…' : 'Export PDF'}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void handleExportStudentReportCsv()} disabled={reportExporting !== null}>
              <Table2 size={14} className="mr-1.5" /> {reportExporting === 'csv' ? 'Building…' : 'Export CSV'}
            </Button>
          </div>
        )}
      </div>

      {/* Profile Header */}
      <div className="glass-card p-5">
        <div className="flex items-start gap-5">
          <div className="relative overflow-hidden w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white text-2xl font-bold shadow-lg">
            {user.firstName[0]}{user.lastName[0]}
            <AvatarImg url={user.avatarUrl} />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold text-slate-950 dark:text-white">{user.firstName} {user.lastName}</h1>
              <Badge color={statusColor[user.status]}>{user.status}</Badge>
              <Badge color={user.role === 'LECTURER' ? 'blue' : 'gray'}>{user.role.replace('_', ' ')}</Badge>
            </div>
            <div className="flex items-center gap-5 mt-3 text-sm text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1.5"><Mail size={14} /> {user.email}</span>
              {user.school && <span className="flex items-center gap-1.5"><School size={14} /> {user.school.name}</span>}
              {user.studentId && <span className="font-mono">{user.studentId}</span>}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">Joined {new Date(user.createdAt).toLocaleDateString('en', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
            {user.role === 'STUDENT' && user.school?.features?.onboardingJourney && (
              <div className="mt-3 max-w-xs">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                  <span>Onboarding journey</span>
                  <span className="tabular-nums font-medium">{user.onboardingProgress ?? 0}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-gray-200 dark:bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${(user.onboardingProgress ?? 0) === 100 ? 'bg-green-500' : 'bg-blue-500'}`}
                    style={{ width: `${user.onboardingProgress ?? 0}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Executive Ed progressive profiling — only ever rendered for a STUDENT who has actually
          been through the post-baseline-capture prompt (profileCompletedAt set); hidden entirely
          for every other school/account so this doesn't show up as a permanent empty card on
          tenants that don't use the feature. Individual fields still fall back to "Not shared"
          since the prompt lets a student skip any one of them. */}
      {/* P9 (D-11.8) — the server admits admins, the student's CEM and that CEM's manager. */}
      {user.role === 'STUDENT' && viewer && ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'CLIENT_EXPERIENCE_MANAGER', 'CEM_MANAGER'].includes(viewer.role) && <CareTeamCard studentId={user.id} />}
      {user.role === 'STUDENT' && user.profileCompletedAt && (
        <div className="glass-card p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white">Profile Details</h3>
            {isBirthdaySoon(user.dateOfBirth) && (
              <span className="flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 px-2 py-1 rounded-full">
                <Cake size={12} /> Birthday coming up
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <ProfileDetailItem icon={IdCard} label="Gender" value={user.gender} restricted={user.demographicsMasked} />
            <ProfileDetailItem icon={Globe2} label="Nationality" value={user.nationality} restricted={user.demographicsMasked} />
            <ProfileDetailItem icon={Briefcase} label="Job Title" value={user.jobTitle} />
            <ProfileDetailItem icon={Building2} label="Company" value={user.company} />
            <ProfileDetailItem
              icon={Cake}
              label="Date of Birth"
              value={formatDateOfBirth(user.dateOfBirth, user.dobYearOmitted)}
            />
            {/* SBS Phase 1 — the delegate's own chatroom/networking choice, read-only here (only the
                delegate can change it, from the mobile app). Executive Ed schools only. */}
            {user.school?.features?.execEdSuite && (
              <>
                <ProfileDetailItem icon={MessageSquare} label="Programme Chatroom" value={consentLabel(user.chatroomConsent)} />
                <ProfileDetailItem icon={Users} label="Networking Directory" value={consentLabel(user.networkingConsent)} />
              </>
            )}
          </div>
        </div>
      )}

      {/* Invigilation access — LECTURER only; grants the exam-QR scanner without a separate
          INVIGILATOR account (dedicated invigilator accounts are created directly on Users). */}
      {user.role === 'LECTURER' && (
        <div className="glass-card p-5">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${user.canInvigilate ? 'bg-blue-100 dark:bg-blue-500/10' : 'bg-gray-100 dark:bg-white/5'}`}>
                <ScanEye size={20} className={user.canInvigilate ? 'text-blue-500' : 'text-gray-400'} />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-950 dark:text-white">Exam Invigilation Access</p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  {user.canInvigilate
                    ? 'Can open the QR scanner on mobile to verify student exam eligibility.'
                    : 'Cannot currently scan exam QR codes — grant access below.'}
                </p>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={handleToggleCanInvigilate} disabled={togglingInvigilate}>
              {togglingInvigilate ? 'Updating…' : user.canInvigilate ? 'Revoke Access' : 'Grant Access'}
            </Button>
          </div>
        </div>
      )}

      {/* Biometric Lock Status */}
      {user.role === 'STUDENT' && user.biometricLockInvalidatedAt && (
        <div className="glass-card p-5 border-red-200 dark:border-red-500/20 bg-red-50/50 dark:bg-red-500/5">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-500/10 flex items-center justify-center flex-shrink-0">
                <Fingerprint size={20} className="text-red-500" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-950 dark:text-white">Biometric lock invalidated</p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Invalidated {new Date(user.biometricLockInvalidatedAt).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })}.
                  This student cannot check in with Face ID/Touch ID until reset — they'll fall back to the school's other allowed method until then.
                </p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleResetBiometricLock}
              disabled={resettingBiometricLock}
            >
              {resettingBiometricLock ? 'Resetting…' : 'Reset Biometric Lock'}
            </Button>
          </div>
        </div>
      )}

      {/* Device Binding — one-account-one-device (Phase 6): what device this student is locked
          to, plus any pending change request right here instead of only on the aggregate queue. */}
      {user.role === 'STUDENT' && (
        <div className="glass-card p-5">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${user.boundDeviceId ? 'bg-green-100 dark:bg-green-500/10' : 'bg-gray-100 dark:bg-white/5'}`}>
                <Smartphone size={20} className={user.boundDeviceId ? 'text-green-500' : 'text-gray-400'} />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-950 dark:text-white">
                  {user.boundDeviceId ? user.boundDeviceModel : 'No device bound yet'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  {user.boundDeviceId
                    ? `Bound since ${user.deviceBoundAt ? new Date(user.deviceBoundAt).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}. This account can only log in from this device.`
                    : 'Auto-binds to whichever device this student first logs in from.'}
                </p>
                {user.boundDeviceId && (
                  <code className="text-[10px] text-slate-500 font-mono block mt-1">{user.boundDeviceId}</code>
                )}
              </div>
            </div>
            {user.boundDeviceId && !user.pendingDeviceId && (
              <Button variant="secondary" size="sm" onClick={handleResetDeviceBinding} disabled={resettingDevice}>
                <RefreshCw size={14} className="mr-1.5" /> {resettingDevice ? 'Resetting…' : 'Reset Device'}
              </Button>
            )}
          </div>

          {user.pendingDeviceId && (
            <div className="mt-4 pt-4 border-t border-gray-100 dark:border-white/5">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-yellow-100 dark:bg-yellow-500/10 flex items-center justify-center flex-shrink-0">
                  <ShieldAlert size={20} className="text-yellow-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-950 dark:text-white">
                    Requesting change to {user.pendingDeviceModel}
                  </p>
                  <div className="flex items-center gap-2 mt-1.5">
                    {user.pendingDeviceReason && <Badge color="yellow">{REASON_LABEL[user.pendingDeviceReason]}</Badge>}
                    <span className="text-[10px] text-slate-500">
                      {user.pendingDeviceRegisteredAt ? new Date(user.pendingDeviceRegisteredAt).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' }) : ''}
                    </span>
                  </div>
                  {user.pendingDeviceNote && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 flex items-start gap-1.5 bg-gray-50 dark:bg-white/5 rounded-lg p-2.5">
                      <FileText size={12} className="mt-0.5 flex-shrink-0" /> {user.pendingDeviceNote}
                    </p>
                  )}
                  <div className="flex items-center gap-2 mt-3">
                    <Button size="sm" onClick={handleApproveDevice} disabled={verifyingDevice || resettingDevice}>
                      <CheckCircle2 size={14} className="mr-1.5" /> Approve
                    </Button>
                    <Button variant="secondary" size="sm" onClick={handleDenyDevice} disabled={verifyingDevice || resettingDevice}>
                      <XCircle size={14} className="mr-1.5" /> Deny
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Role & Access — CustomRole (if assigned) always wins outright over direct permissions;
          shown side by side so an admin can see exactly what's granted vs. what actually governs
          access, plus hierarchy-tier scope for accounts that have one. */}
      {(user.customRoleName || (user.permissions && user.permissions.length > 0) || user.orgUnit || user.scopeLevel !== 'INDIVIDUAL') && (
        <div className="glass-card p-5">
          <div className="flex items-center gap-2 mb-4">
            <ShieldCheck size={18} className="text-blue-500" />
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white">Role &amp; Access</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">
                {user.customRoleName ? 'Custom Role' : 'Direct Permissions'}
              </p>
              {user.customRoleName && (
                <Badge color="blue">{user.customRoleName}</Badge>
              )}
              <div className="flex flex-wrap gap-1.5 mt-2">
                {(user.effectivePermissions ?? []).length === 0 ? (
                  <span className="text-sm text-slate-400 italic">No permissions granted</span>
                ) : (
                  user.effectivePermissions?.map((p) => (
                    <span key={p} className="text-[11px] font-medium px-2 py-1 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300">
                      {p.replace(/_/g, ' ')}
                    </span>
                  ))
                )}
              </div>
            </div>
            {(user.orgUnit || user.scopeLevel !== 'INDIVIDUAL') && (
              <div>
                <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">Organization Scope</p>
                <div className="flex items-center gap-2 text-sm text-slate-950 dark:text-white">
                  <Network size={14} className="text-slate-400" />
                  {user.orgUnit ? `${user.orgUnit.name} (${user.orgUnit.level})` : user.scopeLevel}
                </div>
                {user.isActingHod && <Badge color="yellow">Acting HOD</Badge>}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Security & Compliance — every account-integrity signal in one place: tamper flag,
          terms acceptance, auth enrollment mode, baseline capture state. Nothing here is
          editable — it's a read-only audit view, same spirit as the Attendance History below. */}
      <div className={`glass-card p-5 ${user.tamperFlag ? 'border-red-200 dark:border-red-500/20 bg-red-50/50 dark:bg-red-500/5' : ''}`}>
        <div className="flex items-center gap-2 mb-4">
          {user.tamperFlag ? <AlertTriangle size={18} className="text-red-500" /> : <KeyRound size={18} className="text-blue-500" />}
          <h3 className="text-sm font-semibold text-slate-950 dark:text-white">Security &amp; Compliance</h3>
          {user.tamperFlag && <Badge color="red">Tamper Flagged</Badge>}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <SecurityDetailItem icon={KeyRound} label="Auth Mode" value={user.authMode?.replace(/_/g, ' ')} />
          <SecurityDetailItem
            icon={FileCheck}
            label="Legal agreement accepted"
            value={user.termsAccepted ? `v${user.termsVersion ?? '—'} · ${user.termsAcceptedAt ? new Date(user.termsAcceptedAt).toLocaleDateString('en', { dateStyle: 'medium' }) : ''}` : null}
          />
          <SecurityDetailItem
            icon={Camera}
            label="Baseline Photo"
            value={user.baselineCapturedAt ? new Date(user.baselineCapturedAt).toLocaleDateString('en', { dateStyle: 'medium' }) : null}
          />
          <SecurityDetailItem
            icon={AlertTriangle}
            label="Tamper Flag"
            value={user.tamperFlag ? `Flagged ${user.tamperFlaggedAt ? new Date(user.tamperFlaggedAt).toLocaleDateString('en', { dateStyle: 'medium' }) : ''}` : 'Clear'}
          />
        </div>
        {user.requiresBaselineRetake && (
          <p className="text-xs text-amber-600 dark:text-amber-400 mt-3 flex items-center gap-1.5">
            <AlertTriangle size={12} /> This account is flagged to retake its baseline photo on next check-in.
          </p>
        )}
      </div>

      {/* External Integrations — Canvas/Moodle/Salesforce mapping, only rendered once this
          account has actually been matched by a roster sync (see integration groundwork). */}
      {user.externalIdentifiers && user.externalIdentifiers.length > 0 && (
        <div className="glass-card p-5">
          <div className="flex items-center gap-2 mb-4">
            <Link2 size={18} className="text-blue-500" />
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white">External Integrations</h3>
          </div>
          <div className="space-y-2">
            {user.externalIdentifiers.map((ext) => (
              <div key={`${ext.provider}-${ext.externalId}`} className="flex items-center justify-between text-sm bg-gray-50 dark:bg-white/5 rounded-xl px-4 py-2.5">
                <span className="font-medium text-slate-950 dark:text-white">{ext.provider}</span>
                <span className="font-mono text-xs text-slate-500">{ext.externalId}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {user.role === 'STUDENT' ? (
          <>
            <div className="glass-card p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 flex items-center justify-center">
                  <BookOpen size={20} className="text-blue-500" />
                </div>
                <div>
                  <p className="text-sm text-slate-600 dark:text-slate-400">Enrolled Courses</p>
                  <p className="text-2xl font-bold text-slate-950 dark:text-white">{user.enrollments?.length || 0}</p>
                </div>
              </div>
            </div>
            <div className="glass-card p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-green-50 dark:bg-green-500/10 flex items-center justify-center">
                  <Calendar size={20} className="text-green-500" />
                </div>
                <div>
                  <p className="text-sm text-slate-600 dark:text-slate-400">Total Check-ins</p>
                  <p className="text-2xl font-bold text-slate-950 dark:text-white">{user._count?.attendances ?? user.attendances?.length ?? 0}</p>
                </div>
              </div>
            </div>
            <div className="glass-card p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-500/10 flex items-center justify-center">
                  <TrendingUp size={20} className="text-purple-500" />
                </div>
                <div>
                  <p className="text-sm text-slate-600 dark:text-slate-400">Avg Attendance</p>
                  <p className="text-2xl font-bold text-slate-950 dark:text-white">{overallAttendance}%</p>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="glass-card p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 flex items-center justify-center">
                  <BookOpen size={20} className="text-blue-500" />
                </div>
                <div>
                  <p className="text-sm text-slate-600 dark:text-slate-400">Teaching Courses</p>
                  <p className="text-2xl font-bold text-slate-950 dark:text-white">{user.taughtCourses?.length || 0}</p>
                </div>
              </div>
            </div>
            <div className="glass-card p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-green-50 dark:bg-green-500/10 flex items-center justify-center">
                  <Calendar size={20} className="text-green-500" />
                </div>
                <div>
                  <p className="text-sm text-slate-600 dark:text-slate-400">Total Students</p>
                  <p className="text-2xl font-bold text-slate-950 dark:text-white">
                    {user.taughtCourses?.reduce((sum, c) => sum + (c._count?.enrollments || 0), 0) || 0}
                  </p>
                </div>
              </div>
            </div>
            <div className="glass-card p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-500/10 flex items-center justify-center">
                  <TrendingUp size={20} className="text-purple-500" />
                </div>
                <div>
                  <p className="text-sm text-slate-600 dark:text-slate-400">Total Classes</p>
                  <p className="text-2xl font-bold text-slate-950 dark:text-white">
                    {user.taughtCourses?.reduce((sum, c) => sum + (c._count?.classes || 0), 0) || 0}
                  </p>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Course Stats */}
      {user.role === 'STUDENT' && user.courseStats && user.courseStats.length > 0 && (
        <div className="glass-card overflow-hidden">
          <div className="p-5 border-b border-gray-100 dark:border-white/5">
            <h3 className="text-lg font-semibold text-slate-950 dark:text-white">Course Attendance</h3>
          </div>
          <table className="w-full text-sm gradient-table">
            <thead>
              <tr>
                <th>Course</th>
                <th>Classes Attended</th>
                <th>Total Classes</th>
                <th>Attendance %</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody className="text-slate-800 dark:text-gray-300">
              {user.courseStats.map((cs) => {
                const threshold = user.school?.attendanceThreshold ?? 80;
                return (
                <tr
                  key={cs.courseId}
                  onClick={() => navigate(`/admin/users/${id}/courses/${cs.courseId}`)}
                  className="cursor-pointer hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                >
                  <td className="font-medium text-slate-950 dark:text-white">{cs.courseName}</td>
                  <td>{cs.attended}</td>
                  <td>{cs.total}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 bg-gray-100 dark:bg-gray-700 rounded-full max-w-[120px]">
                        <div
                          className={`h-2 rounded-full ${cs.percentage >= threshold ? 'bg-green-500' : cs.percentage >= 50 ? 'bg-yellow-500' : 'bg-red-500'}`}
                          style={{ width: `${cs.percentage}%` }}
                        />
                      </div>
                      <span className="font-medium">{cs.percentage}%</span>
                    </div>
                  </td>
                  <td>
                    <Badge color={cs.percentage >= threshold ? 'green' : 'red'}>
                      {cs.percentage >= threshold ? 'Eligible' : 'At Risk'}
                    </Badge>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 11-05 — every expected session, filtered by year/course, grouped by week or month. */}
      {user.role === 'STUDENT' && <StudentAttendanceAnalytics student={user} history={history} />}

      {/* Lecturer's Courses — grouped by term, only the active term expanded by default. */}
      {user.role === 'LECTURER' && user.taughtCourses && user.taughtCourses.length > 0 && (
        <div className="glass-card overflow-hidden">
          <div className="p-5 border-b border-gray-100 dark:border-white/5">
            <h3 className="text-lg font-semibold text-slate-950 dark:text-white">Teaching Courses</h3>
          </div>
          {(() => {
            const groups: { key: string; name: string; status: 'ACTIVE' | 'ARCHIVED' | null; courses: NonNullable<typeof user.taughtCourses> }[] = [];
            const idx = new Map<string, number>();
            for (const c of user.taughtCourses) {
              const key = c.termId ?? c.termName ?? 'unassigned';
              let i = idx.get(key);
              if (i === undefined) {
                i = groups.length;
                idx.set(key, i);
                groups.push({ key, name: c.termName ?? 'No term assigned', status: c.termStatus, courses: [] });
              }
              groups[i].courses.push(c);
            }
            return groups.map((g) => (
              <details key={g.key} open={g.status === 'ACTIVE' || g.key === 'unassigned'} className="border-b border-gray-100 dark:border-white/5 last:border-b-0 group">
                <summary className="flex items-center justify-between gap-3 px-5 py-3.5 cursor-pointer hover:bg-gray-50/50 dark:hover:bg-white/5 transition-colors list-none">
                  <span className="flex items-center gap-2 font-semibold text-sm text-slate-950 dark:text-white">
                    {g.name}
                    {g.status === 'ACTIVE' && <Badge color="green">Active</Badge>}
                    {g.status === 'ARCHIVED' && <Badge color="gray">Archived</Badge>}
                  </span>
                  <span className="text-xs text-slate-500">{g.courses.length} course{g.courses.length === 1 ? '' : 's'}</span>
                </summary>
                <table className="w-full text-sm gradient-table">
                  <thead>
                    <tr>
                      <th>Course</th>
                      <th>Code</th>
                      <th>Enrolled Students</th>
                      <th>Total Classes</th>
                      <th>Attendance %</th>
                    </tr>
                  </thead>
                  <tbody className="text-slate-800 dark:text-gray-300">
                    {g.courses.map((c) => (
                      <tr key={c.id}>
                        <td className="font-medium text-slate-950 dark:text-white">{c.name}</td>
                        <td className="font-mono">{c.code}</td>
                        <td>{c._count?.enrollments || 0}</td>
                        <td>{c._count?.classes || 0}</td>
                        <td className={c.attendanceRate < 50 ? 'text-red-600 dark:text-red-400 font-semibold' : ''}>{c.attendanceRate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            ));
          })()}
        </div>
      )}

      {/* Attendance History — grouped Term -> Course -> sessions so a multi-year audit doesn't
          dump one giant chronological table on the admin; only the most recent term auto-expands. */}
      {history.length > 0 && (
        <div className="glass-card overflow-hidden">
          <div className="p-5 border-b border-gray-100 dark:border-white/5">
            <h3 className="text-lg font-semibold text-slate-950 dark:text-white">Attendance History</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Complete lifetime check-in log, grouped by term and course.</p>
          </div>
          {historyByTerm.map((termGroup) => {
            const isExpanded = expandedTerms.has(termGroup.termKey);
            return (
              <div key={termGroup.termKey} className="border-b border-gray-100 dark:border-white/5 last:border-b-0">
                <button
                  type="button"
                  onClick={() => toggleTerm(termGroup.termKey)}
                  className="w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-gray-50/50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <span className="font-semibold text-sm text-slate-950 dark:text-white">{termGroup.termName}</span>
                  <span className="flex items-center gap-2 text-xs text-slate-500">
                    {termGroup.courses.reduce((n, c) => n + c.records.length, 0)} entries
                    <span className={`transition-transform ${isExpanded ? 'rotate-90' : ''}`}>›</span>
                  </span>
                </button>
                {isExpanded && termGroup.courses.map((course) => (
                  <div key={course.courseKey} className="px-5 pb-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5 mt-2">{course.courseName}</p>
                    <table className="w-full text-sm gradient-table">
                      <thead>
                        <tr>
                          <th>Class</th>
                          <th>Timestamp</th>
                          <th>Room</th>
                          <th>Device</th>
                          <th>Type</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody className="text-slate-800 dark:text-gray-300">
                        {course.records.map((a) => (
                          <tr key={a.id}>
                            <td>{a.class?.title || '-'}</td>
                            <td>{new Date(a.checkInAt).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                            <td>{a.class?.room || '—'}</td>
                            <td>
                              {a.verification?.deviceModel ? (
                                <div>
                                  <p>{a.verification.deviceModel}</p>
                                  {a.verification.deviceId && (
                                    <p className="text-[10px] text-slate-500 font-mono truncate max-w-[140px]">{a.verification.deviceId}</p>
                                  )}
                                </div>
                              ) : '—'}
                            </td>
                            <td>
                              <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                                a.checkInType === 'BLE' ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400' :
                                a.checkInType === 'QR' ? 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-400' :
                                'bg-gray-100 text-gray-700 dark:bg-gray-500/20 dark:text-slate-500'
                              }`}>
                                {formatCheckInType(a.checkInType)}
                              </span>
                            </td>
                            <td><Badge color="green">{a.status}</Badge></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ProfileDetailItem({
  icon: Icon,
  label,
  value,
  restricted,
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string;
  value?: string | null;
  /** Executive Ed Phase 4 — true when this field is null only because the viewer's tier can't see
      it (server's demographicsMasked), not because the student never shared it. Distinguishes
      "Restricted" (a permissions gate) from "Not shared" (the student's own choice) so an admin
      isn't misled into thinking a masked field is simply empty. */
  restricted?: boolean;
}) {
  const displayValue = value || (restricted ? 'Restricted' : 'Not shared');
  return (
    <div className="flex items-start gap-2.5">
      <div className="w-8 h-8 rounded-lg bg-gray-50 dark:bg-white/5 flex items-center justify-center flex-shrink-0 mt-0.5">
        <Icon size={14} className="text-slate-500 dark:text-slate-400" />
      </div>
      <div className="min-w-0">
        <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
        <p className={`text-sm font-medium truncate ${value ? 'text-slate-950 dark:text-white' : 'text-slate-400 dark:text-slate-600 italic'}`}>
          {displayValue}
        </p>
      </div>
    </div>
  );
}

/** Same layout as ProfileDetailItem, minus the "restricted vs not shared" distinction that only
 * applies to student-shared profile fields — security/compliance fields are either set or not. */
function SecurityDetailItem({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string;
  value?: string | null;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <div className="w-8 h-8 rounded-lg bg-gray-50 dark:bg-white/5 flex items-center justify-center flex-shrink-0 mt-0.5">
        <Icon size={14} className="text-slate-500 dark:text-slate-400" />
      </div>
      <div className="min-w-0">
        <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
        <p className={`text-sm font-medium truncate ${value ? 'text-slate-950 dark:text-white' : 'text-slate-400 dark:text-slate-600 italic'}`}>
          {value || 'Not set'}
        </p>
      </div>
    </div>
  );
}

/** Full date as before; a year-omitted birthday (SBS Phase 1) shows day and month only — its stored
 * year is a placeholder, never the delegate's real one. Formatted in UTC so the day can't shift. */
function formatDateOfBirth(dateOfBirth?: string | null, yearOmitted?: boolean): string | null {
  if (!dateOfBirth) return null;
  if (yearOmitted) {
    return `${new Date(dateOfBirth).toLocaleDateString('en', { month: 'long', day: 'numeric', timeZone: 'UTC' })} (year not shared)`;
  }
  return new Date(dateOfBirth).toLocaleDateString('en', { year: 'numeric', month: 'long', day: 'numeric' });
}

/** null = the delegate hasn't been asked yet — shown as that, never as "No". */
function consentLabel(consent?: boolean | null): string {
  if (consent === true) return 'Opted in';
  if (consent === false) return 'Opted out';
  return 'Not asked yet';
}

/** True when `dateOfBirth`'s month/day falls within the next 7 days (year-agnostic) — mirrors the
 * admin-heads-up window the birthday.service.ts sweep notifies on, so this badge and that push
 * notification agree on what "coming up" means. */
function isBirthdaySoon(dateOfBirth?: string | null): boolean {
  if (!dateOfBirth) return false;
  const dob = new Date(dateOfBirth);
  const now = new Date();
  for (let offset = 0; offset <= 7; offset++) {
    const check = new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);
    if (check.getUTCMonth() === dob.getUTCMonth() && check.getUTCDate() === dob.getUTCDate()) return true;
  }
  return false;
}
