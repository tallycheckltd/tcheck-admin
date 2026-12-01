import { lazy, Suspense, useState } from 'react';
import { CheckoutReview, ShadowLine, CLASS_FLAG_LABEL } from '../../components/attendance/CheckoutReview';
import { useParams, useNavigate } from 'react-router-dom';
import { useApi, useMutation } from '../../hooks/useApi';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { ForensicDetailModal } from '../../components/ForensicDetailModal';
import { CourseDrilldown, CourseDrilldownBackLink } from '../../components/shared/CourseDrilldown';
import { RoomSignalMap } from '../../components/admin/heatmap/RoomSignalMap';
import { StudentSignalDrilldown } from '../../components/admin/heatmap/StudentSignalDrilldown';
import { QrCode, Sparkles, UserCheck, Users, Clock, Search, Download, Info, FileDown, ArrowUpCircle, AlertTriangle } from 'lucide-react';
import { exportSessionLedgerPdf } from '../../lib/adminPdfExport';
import type { ClassAttendanceStat, ClassAttendanceDetail } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { csvField } from '../../lib/csv';
import { formatClassCalendarDate, formatClassTimeLocal } from '../../utils/classDateDisplay';
import { formatCheckInType } from '../../utils/checkInTypeLabel';
import { seesUnfilteredBySchoolOrUnit } from '../../lib/rbac';
import { useCan } from '../../hooks/useCan';
import { CorrectionModal } from '../../components/classes/CorrectionModal';
import { schoolHasLearningChecks } from '../../lib/learningChecks';

// Learning checks (lecturer): its own chunk, loaded only where the school has the feature.
const LearningCheckSection = lazy(() => import('../../components/learning/LearningCheckSection'));

export function ClassAttendancePage() {
  const { classId, courseId } = useParams<{ classId: string; courseId: string }>();
  const { user } = useAuth();
  // QA plan B1: without this, SCHOOL_ADMIN/hierarchy roles got `lecturerId=<their own id>`
  // appended to /attendance/class-stats — they don't teach, so that always returned nothing.
  // (This does not change server-side scoping of class-stats — that's B5, deliberately untouched.)
  const isAdmin = seesUnfilteredBySchoolOrUnit(user?.role);

  if (classId) {
    return <ClassDetailView classId={classId} />;
  }

  if (courseId) {
    return <ClassStatsListView lecturerId={isAdmin ? undefined : user?.id} courseId={courseId} />;
  }

  return <CourseAttendanceListView lecturerId={isAdmin ? undefined : user?.id} />;
}

/** Level 1: course cards, grouped client-side from the same class-stats payload Level 2 uses — no new API. */
function CourseAttendanceListView({ lecturerId }: { lecturerId?: string }) {
  const navigate = useNavigate();
  const queryParams = lecturerId ? `?lecturerId=${lecturerId}` : '';
  const { data: stats } = useApi<ClassAttendanceStat[]>(`/attendance/class-stats${queryParams}`);

  const courseGroups = Array.from(
    (stats ?? []).reduce((map, s) => {
      const existing = map.get(s.course.id);
      if (existing) existing.count += 1;
      else map.set(s.course.id, { course: s.course, count: 1 });
      return map;
    }, new Map<string, { course: ClassAttendanceStat['course']; count: number }>()).values(),
  ).sort((a, b) => a.course.code.localeCompare(b.course.code));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-950 dark:text-white">Session attendance</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{courseGroups.length} courses with scheduled sessions</p>
      </div>
      <CourseDrilldown
        groups={courseGroups}
        onSelect={(courseId) => navigate(`/attendance/course/${courseId}`)}
        countNoun="session"
        countNounPlural="sessions"
        emptyTitle="No sessions yet — none scheduled, or none tagged to your school/department"
      />
    </div>
  );
}

function ClassStatsListView({ lecturerId, courseId }: { lecturerId?: string; courseId?: string }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const attendanceThreshold = user?.school?.attendanceThreshold ?? 80;
  const queryParams = lecturerId ? `?lecturerId=${lecturerId}` : '';
  // P14 (D-12A.6): "Show flagged sessions only" — off by default, so the ledger looks as it did.
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const flagQs = flaggedOnly ? `${queryParams ? '&' : '?'}flaggedOnly=1` : '';
  const { data: stats } = useApi<ClassAttendanceStat[]>(`/attendance/class-stats${queryParams}${flagQs}`, {
    refetchIntervalMs: 30_000,
    refetchWhenVisible: true,
  });
  const strict = (stats ?? []).some((s) => s.checkoutMode && s.checkoutMode !== 'OFF');
  const [search, setSearch] = useState('');
  const [pdfExporting, setPdfExporting] = useState(false);

  const courseScoped = courseId ? stats?.filter((s) => s.course.id === courseId) : stats;
  const courseName = courseId ? courseScoped?.[0]?.course : undefined;
  const filtered = courseScoped?.filter((s) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return s.title.toLowerCase().includes(q) || s.course.name.toLowerCase().includes(q) || s.course.code.toLowerCase().includes(q);
  });

  const exportCSV = () => {
    if (!filtered) return;
    const headers = ['Class', 'Course', 'Date', 'Enrolled', 'Checked In', 'Rate', 'Aura', 'QR', 'Manual'];
    const rows = filtered.map((s) =>
      [
        csvField(s.title),
        csvField(s.course.name),
        csvField(formatClassCalendarDate(s.date)),
        csvField(s.totalEnrolled),
        csvField(s.totalCheckedIn),
        csvField(`${s.attendanceRate}%`),
        csvField(s.checkInBreakdown.BLE),
        csvField(s.checkInBreakdown.QR),
        csvField(s.checkInBreakdown.MANUAL),
      ].join(','),
    );
    const csv = ['\uFEFF' + headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'class-attendance.csv';
    a.click();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-[200px]">
          {courseId && <CourseDrilldownBackLink onClick={() => navigate('/attendance')} />}
          <h1 className="text-2xl font-bold text-slate-950 dark:text-white">
            {courseName ? `${courseName.code} — ${courseName.name}` : 'Session attendance'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Drill into Aura, QR, and manual paths with clear rates per scheduled class.
          </p>
          <div className="mt-4 flex flex-wrap gap-3 rounded-xl border border-slate-200/90 bg-white/80 px-3 py-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
            <span className="inline-flex items-center gap-2">
              <span className="h-3 w-3 rounded-sm bg-violet-500/70" aria-hidden />
              Violet · Aura sensor
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-3 w-3 rounded-sm bg-purple-400/65" aria-hidden />
              Purple · QR scans
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-3 w-3 rounded-sm bg-slate-400/80" aria-hidden />
              Slate · Manual override
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={exportCSV}>
            <Download size={16} className="mr-1" /> Export CSV
          </Button>
          <Button
            variant="secondary"
            disabled={!filtered?.length || pdfExporting}
            onClick={async () => {
              if (!filtered?.length) return;
              setPdfExporting(true);
              try {
                await exportSessionLedgerPdf(filtered, 'tcheck-session-attendance');
              } catch {
                window.alert('Could not generate PDF. Try Chrome or Edge on desktop.');
              } finally {
                setPdfExporting(false);
              }
            }}
          >
            <FileDown size={16} className="mr-1" />
            {pdfExporting ? 'PDF…' : 'Download PDF'}
          </Button>
        </div>
      </div>

      {strict && user?.role !== 'LECTURER' && <ShadowLine />}
      {(strict || flaggedOnly) && (
        <label className="flex items-center gap-2 text-sm" data-testid="flagged-only">
          <input type="checkbox" checked={flaggedOnly} onChange={(e) => setFlaggedOnly(e.target.checked)} /> Show flagged sessions only
        </label>
      )}
      <div className="relative max-w-md">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-slate-400" />
        <input
          type="text"
          placeholder="Search by class or course..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2 rounded-xl text-sm bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-slate-950 dark:text-white placeholder:text-slate-500"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 shadow-sm dark:border-slate-800 dark:bg-slate-950/60 dark:shadow-none">
        <div className="flex items-start gap-2 border-b border-slate-100 px-4 py-3 text-[11px] text-slate-500 dark:border-slate-900 dark:text-slate-400">
          <Info size={14} className="mt-0.5 shrink-0 text-slate-400" aria-hidden />
          <span>
            Rate divides checked-in learners by rostered enrollments on the course.
            Opens the live roster audit trail — same surfaces students see on mobile for that session window.
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-[900px] w-full border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-900/90 dark:text-slate-400">
              <th className="px-5 py-3">Session</th>
              <th className="px-4 py-3">Course</th>
              <th className="px-4 py-3">Scheduled</th>
              <th className="whitespace-nowrap px-4 py-3 tabular-nums">Enrolled</th>
              <th className="whitespace-nowrap px-4 py-3 tabular-nums text-center">Present</th>
              <th className="px-4 py-3">Rate</th>
              {strict && <th className="px-4 py-3">Complete</th>}
              <th className="px-4 py-3 text-center">Aura</th>
              <th className="px-4 py-3 text-center">QR</th>
              <th className="px-4 py-3 text-center">Manual</th>
              <th className="whitespace-nowrap px-5 py-3 text-right"></th>
            </tr>
          </thead>
          <tbody className="text-slate-800 dark:text-slate-300">
            {filtered?.map((s) => (
              <tr
                key={s.id}
                className="border-t border-slate-100 hover:bg-slate-50/80 dark:border-slate-900/70 dark:hover:bg-white/[0.03]"
              >
                <td className="max-w-[200px] px-5 py-3 align-top font-semibold text-slate-950 dark:text-white">
                  <span className="line-clamp-2">{s.title}</span>
                </td>
                <td className="px-4 py-3 align-top">
                  <div className="font-medium text-slate-900 dark:text-slate-100">{s.course.code}</div>
                  <div className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-500">{s.course.name}</div>
                </td>
                <td className="whitespace-nowrap px-4 py-3 align-top text-slate-600 dark:text-slate-400">
                  {formatClassCalendarDate(s.date)}
                </td>
                <td className="px-4 py-3 align-top tabular-nums text-slate-700 dark:text-slate-400">{s.totalEnrolled}</td>
                <td className="px-4 py-3 text-center align-top tabular-nums font-medium text-slate-950 dark:text-white">
                  {s.totalCheckedIn}
                </td>
                <td className="px-4 py-3 align-top">
                  <div className="flex flex-col gap-1">
                    <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full transition-colors"
                        style={{
                          width: `${Math.min(100, s.attendanceRate)}%`,
                          background:
                            s.attendanceRate >= attendanceThreshold ? 'rgb(22 163 74 / 0.85)' : s.attendanceRate >= 50 ? 'rgb(180 83 9)' : 'rgb(185 28 28)',
                        }}
                      />
                    </div>
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        s.attendanceRate >= attendanceThreshold
                          ? 'text-emerald-700 dark:text-emerald-400/90'
                          : s.attendanceRate >= 50
                            ? 'text-amber-800 dark:text-amber-400/90'
                            : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {s.attendanceRate}%
                    </span>
                  </div>
                </td>
                {strict && (
                  <td className="px-4 py-3 align-top text-xs" data-testid="complete-rate">
                    <span className="font-semibold tabular-nums">{s.completeRate == null ? '—' : `${s.completeRate}%`}</span>
                    {(s.checkoutClassFlags ?? []).map((f) => <p key={f} className="text-amber-700 dark:text-amber-400">{CLASS_FLAG_LABEL[f] ?? f}</p>)}
                  </td>
                )}
                <td className="px-4 py-3 text-center align-top">
                  <span className="inline-flex items-center justify-center gap-1 rounded-full bg-violet-500/10 px-2 py-0.5 text-xs font-semibold text-violet-800 dark:bg-violet-500/15 dark:text-violet-300">
                    <Sparkles size={12} className="shrink-0" aria-hidden />
                    {s.checkInBreakdown.BLE}
                  </span>
                </td>
                <td className="px-4 py-3 text-center align-top">
                  <span className="inline-flex items-center justify-center gap-1 rounded-full bg-purple-500/12 px-2 py-0.5 text-xs font-semibold text-purple-800 dark:bg-purple-300/95">
                    <QrCode size={12} className="shrink-0" aria-hidden />
                    {s.checkInBreakdown.QR}
                  </span>
                </td>
                <td className="px-4 py-3 text-center align-top">
                  <span className="inline-flex items-center justify-center gap-1 rounded-full bg-slate-500/12 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <UserCheck size={12} className="shrink-0 text-slate-500" aria-hidden />
                    {s.checkInBreakdown.MANUAL}
                  </span>
                </td>
                <td className="whitespace-nowrap px-5 py-3 align-top text-right">
                  <a
                    href={`/attendance/${s.id}`}
                    className="text-sm font-semibold text-slate-800 underline-offset-4 hover:text-slate-950 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                  >
                    Open roster
                  </a>
                </td>
              </tr>
            ))}
            {(!filtered || filtered.length === 0) && (
              <tr>
                <td colSpan={10} className="px-5 py-16 text-center text-slate-500 dark:text-slate-400">
                  No sessions found for this roster.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}

function ClassDetailView({ classId }: { classId: string }) {
  const { data, refetch } = useApi<ClassAttendanceDetail>(`/attendance/class/${classId}`, {
    refetchIntervalMs: 15_000,
    refetchWhenVisible: true,
  });
  const { mutate: manualCheck } = useMutation('post');
  const { mutate: promote, loading: promoting } = useMutation('post');
  const [manualModal, setManualModal] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState('');
  const [selectedAttendanceId, setSelectedAttendanceId] = useState<string | null>(null);
  const [drilldownStudent, setDrilldownStudent] = useState<{ id: string; name: string } | null>(null);
  // F5: correct a student who was there but whose check-in failed (editors, and the class's lecturer).
  const { user } = useAuth();
  const canEditClasses = useCan('MANAGE_COURSES') && user?.role !== 'LECTURER';
  const [correcting, setCorrecting] = useState<{ id: string; name: string; kind: 'ADD' | 'CHECK_OUT' } | null>(null);
  const [correctionFlash, setCorrectionFlash] = useState<string | null>(null);

  const handleManualCheckIn = async () => {
    if (!selectedStudent) return;
    await manualCheck('/attendance/manual-check-in', { userId: selectedStudent, classId });
    setManualModal(false);
    setSelectedStudent('');
    refetch();
  };

  const handlePromote = async () => {
    const module = data?.classInfo.module;
    if (!module) return;
    if (!confirm('Complete this module and unlock the next stage for this student?')) return;
    await promote(`/students/${module.studentId}/promote?moduleId=${module.id}`);
    refetch();
  };

  if (!data) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const bleCount = data.attendances.filter((a) => a.checkInType === 'BLE').length;
  const qrCount = data.attendances.filter((a) => a.checkInType === 'QR').length;
  const manualCount = data.attendances.filter((a) => a.checkInType === 'MANUAL').length;
  // F5: corrections from the class start until 14 days after it ends, where the school has them on.
  const classStartMs = new Date(data.classInfo.startTime).getTime();
  const classEndMs = new Date(data.classInfo.endTime).getTime();
  const canCorrect = !!user?.school?.features?.classChanges && (canEditClasses || user?.role === 'LECTURER')
    && Date.now() >= classStartMs && Date.now() - classEndMs <= 14 * 86_400_000;

  return (
    <div className="space-y-5">
      <CorrectionModal classId={classId} student={correcting} kind={correcting?.kind ?? 'ADD'} asLecturer={!canEditClasses}
        onClose={() => setCorrecting(null)} onDone={(m) => { setCorrecting(null); setCorrectionFlash(m); refetch(); }} />
      {correctionFlash && (
        <div role="status" className="glass-card p-3 text-sm text-slate-800 dark:text-slate-200 flex justify-between gap-3">
          <span>{correctionFlash}</span>
          <button onClick={() => setCorrectionFlash(null)} className="text-slate-500 cursor-pointer" aria-label="Dismiss">×</button>
        </div>
      )}
      <a href="/attendance" className="flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900 dark:hover:text-slate-300 transition-colors">
        &larr; Back to Attendance
      </a>

      {/* Class Info Header */}
      <div className="glass-card p-5">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-950 dark:text-white">{data.classInfo.title}</h1>
            <p className="text-slate-600 dark:text-slate-400 mt-1">
              {data.classInfo.courseName} ({data.classInfo.courseCode})
            </p>
            <div className="flex items-center gap-4 mt-3 text-sm text-slate-600">
              <span className="flex items-center gap-1"><Clock size={14} /> {formatClassCalendarDate(data.classInfo.date)}</span>
              <span>
                {formatClassTimeLocal(data.classInfo.startTime)} – {formatClassTimeLocal(data.classInfo.endTime)}
              </span>
              {data.classInfo.room && <span>Room: {data.classInfo.room}</span>}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {data.classInfo.module?.status === 'ACTIVE' && (
              <Button variant="secondary" onClick={handlePromote} disabled={promoting}>
                <ArrowUpCircle size={16} className="mr-1" /> {promoting ? 'Promoting…' : 'Promote to Next Stage'}
              </Button>
            )}
            <Button onClick={() => setManualModal(true)}>
              <UserCheck size={16} className="mr-1" /> Manual Check-in
            </Button>
          </div>
        </div>
      </div>

      <RoomSignalMap beacon={data.classInfo.beacon} attendances={data.attendances} />

      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="glass-card p-4 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">Enrolled</p>
          <p className="text-2xl font-bold text-slate-950 dark:text-white">{data.totalEnrolled}</p>
        </div>
        <div className="glass-card p-4 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">Checked In</p>
          <p className="text-2xl font-bold text-green-600 dark:text-green-400">{data.totalCheckedIn}</p>
        </div>
        <div className="glass-card p-4 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400 flex items-center justify-center gap-1"><Sparkles size={14} /> Aura</p>
          <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{bleCount}</p>
        </div>
        <div className="glass-card p-4 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400 flex items-center justify-center gap-1"><QrCode size={14} /> QR Code</p>
          <p className="text-2xl font-bold text-purple-600 dark:text-purple-400">{qrCount}</p>
        </div>
        <div className="glass-card p-4 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400 flex items-center justify-center gap-1"><UserCheck size={14} /> Manual</p>
          <p className="text-2xl font-bold text-slate-600 dark:text-slate-400">{manualCount}</p>
        </div>
      </div>

      {/* P14 (D-12A.6) — check-out completeness for this session (SHADOW/ENFORCED institutions only). */}
      <CheckoutReview classId={classId} />

      {/* Learning checks — the class's lecturer: slides, review, summary, note. Hidden unless the school has it on. */}
      {user?.role === 'LECTURER' && schoolHasLearningChecks(user.school) && (
        <Suspense fallback={null}><LearningCheckSection classId={classId} courseId={data.classInfo.courseId} /></Suspense>
      )}

      {/* Checked-in Students */}
      <div className="glass-card overflow-hidden">
        <div className="p-5 border-b border-gray-100 dark:border-white/5">
          <h3 className="text-lg font-semibold text-slate-950 dark:text-white flex items-center gap-2">
            <Users size={20} /> Checked-in Students ({data.totalCheckedIn})
          </h3>
        </div>
        <div className="overflow-x-auto">
        <table className="w-full text-sm gradient-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Student Name</th>
              <th>Student ID</th>
              <th>Check-in Time</th>
              <th>Check-out Time</th>
              <th>Method</th>
              <th>Signal (RSSI)</th>
              <th title="This student's most recent failed attempt before they eventually checked in">Last Failed Attempt</th>
            </tr>
          </thead>
          <tbody className="text-slate-800 dark:text-gray-300">
            {data.attendances.map((a, i) => (
              <tr key={a.id}>
                <td className="text-slate-600 dark:text-slate-400">{i + 1}</td>
                <td className="font-medium text-slate-950 dark:text-white">
                  <button
                    type="button"
                    onClick={() => setDrilldownStudent({ id: a.user?.id ?? a.userId, name: `${a.user?.firstName} ${a.user?.lastName}` })}
                    className="hover:underline cursor-pointer"
                    title="View today's signal activity"
                  >
                    {a.user?.firstName} {a.user?.lastName}
                  </button>
                </td>
                <td className="font-mono text-xs">{a.user?.studentId || '-'}</td>
                <td>{new Date(a.checkInAt).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</td>
                <td>
                  {a.checkOutAt ? new Date(a.checkOutAt).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' }) : '-'}
                  {!a.checkOutAt && a.status !== 'REJECTED' && canCorrect && Date.now() > classEndMs && (
                    <button onClick={() => setCorrecting({ id: a.user?.id ?? a.userId, name: `${a.user?.firstName} ${a.user?.lastName}`, kind: 'CHECK_OUT' })}
                      className="ml-2 text-xs text-blue-500 hover:text-blue-600 font-medium cursor-pointer">Fill in</button>
                  )}
                </td>
                <td>
                  <button
                    type="button"
                    onClick={() => setSelectedAttendanceId(a.id)}
                    title="View forensic detail"
                    className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full cursor-pointer hover:ring-2 hover:ring-offset-1 hover:ring-offset-transparent transition-shadow ${
                      a.status === 'REJECTED' ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-400 hover:ring-red-400/50' :
                      a.checkInType === 'BLE' ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400 hover:ring-blue-400/50' :
                      a.checkInType === 'QR' ? 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-400 hover:ring-purple-400/50' :
                      'bg-gray-100 text-gray-700 dark:bg-gray-500/20 dark:text-slate-500 hover:ring-gray-400/50'
                    }`}
                  >
                    {a.status === 'REJECTED' && <AlertTriangle size={12} />}
                    {a.status !== 'REJECTED' && a.checkInType === 'BLE' && <Sparkles size={12} />}
                    {a.status !== 'REJECTED' && a.checkInType === 'QR' && <QrCode size={12} />}
                    {a.status !== 'REJECTED' && a.checkInType === 'MANUAL' && <UserCheck size={12} />}
                    {a.status === 'REJECTED' ? 'Rejected' : formatCheckInType(a.checkInType)}
                  </button>
                </td>
                <td className="font-mono text-xs">{a.beaconRSSI ?? '-'}</td>
                <td className="font-mono text-xs text-amber-600 dark:text-amber-400">{a.lastFailedAvgRssi != null ? `${a.lastFailedAvgRssi} dBm` : '-'}</td>
              </tr>
            ))}
            {data.attendances.length === 0 && (
              <tr><td colSpan={8} className="text-center py-6 text-slate-600 dark:text-slate-400">No check-ins yet</td></tr>
            )}
          </tbody>
        </table>
        </div>
      </div>

      {/* Absent Students */}
      {data.absentStudents.length > 0 && (
        <div className="glass-card overflow-hidden">
          <div className="p-5 border-b border-gray-100 dark:border-white/5">
            <h3 className="text-lg font-semibold text-red-600 dark:text-red-400 flex items-center gap-2">
              Absent Students ({data.absentStudents.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
          <table className="w-full text-sm gradient-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Student Name</th>
                <th>Student ID</th>
                <th title="This student's most recent failed check-in attempt today">Last Failed Attempt</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody className="text-slate-800 dark:text-gray-300">
              {data.absentStudents.map((s, i) => (
                <tr key={s.id}>
                  <td className="text-slate-600 dark:text-slate-400">{i + 1}</td>
                  <td className="font-medium text-slate-950 dark:text-white">
                    <button
                      type="button"
                      onClick={() => setDrilldownStudent({ id: s.id, name: `${s.firstName} ${s.lastName}` })}
                      className="hover:underline cursor-pointer"
                      title="View today's signal activity"
                    >
                      {s.firstName} {s.lastName}
                    </button>
                  </td>
                  <td className="font-mono text-xs">{s.studentId || '-'}</td>
                  <td className="font-mono text-xs text-amber-600 dark:text-amber-400">{s.lastFailedAvgRssi != null ? `${s.lastFailedAvgRssi} dBm` : '-'}</td>
                  <td>
                    <button
                      onClick={() => { setSelectedStudent(s.id); setManualModal(true); }}
                      className="text-xs text-blue-500 hover:text-blue-600 font-medium cursor-pointer"
                    >
                      Check in manually
                    </button>
                    {canCorrect && (
                      <button onClick={() => setCorrecting({ id: s.id, name: `${s.firstName} ${s.lastName}`, kind: 'ADD' })}
                        className="ml-3 text-xs text-blue-500 hover:text-blue-600 font-medium cursor-pointer">
                        Correct attendance
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* Manual Check-in Modal */}
      <Modal open={manualModal} onClose={() => { setManualModal(false); setSelectedStudent(''); }} title="Manual Check-in">
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Select a student to manually check in for this class.
          </p>
          <select
            value={selectedStudent}
            onChange={(e) => setSelectedStudent(e.target.value)}
            className="w-full rounded-xl px-4 py-2.5 text-sm bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-slate-950 dark:text-white"
          >
            <option value="">Select student</option>
            {data.absentStudents.map((s) => (
              <option key={s.id} value={s.id}>{s.firstName} {s.lastName} ({s.studentId || 'N/A'})</option>
            ))}
          </select>
          <Button onClick={handleManualCheckIn} className="w-full" disabled={!selectedStudent}>
            <UserCheck size={16} className="mr-1" /> Check In Student
          </Button>
        </div>
      </Modal>

      <ForensicDetailModal attendanceId={selectedAttendanceId} onClose={() => setSelectedAttendanceId(null)} />

      {drilldownStudent && (
        <StudentSignalDrilldown
          open={!!drilldownStudent}
          onClose={() => setDrilldownStudent(null)}
          classId={classId}
          studentId={drilldownStudent.id}
          studentName={drilldownStudent.name}
          successfulCheckIn={data.attendances.find((a) => a.userId === drilldownStudent.id) ?? null}
        />
      )}
    </div>
  );
}
