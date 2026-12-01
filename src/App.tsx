import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { RequireSuperAdmin } from './components/guards/RequireSuperAdmin';
import { RequireRole } from './components/guards/RequireRole';
import { CemTeamPage } from './pages/cem/CemTeamPage';
import { PlatformAuditPage } from './pages/platform/AuditPage';
import { AuditLogPage } from './pages/admin/AuditLogPage';
import { PlatformHomePage, PlatformInstitutionsPage, PlatformTenantPage, PlatformOnboardingPage, PlatformBillingPage, PlatformGrantsPage, PlatformSupportSessionPage, PlatformFleetPage, PlatformAnalyticsPage } from './pages/platform/PlatformPages';
import { GroupViewPage } from './pages/insights/GroupViewPage';
import { LoginPage } from './pages/auth/LoginPage';
import { MicrosoftCallbackPage } from './pages/auth/MicrosoftCallbackPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { ProfilePage } from './pages/ProfilePage';
import { OverviewPage } from './pages/admin/OverviewPage';
import { AcademicsPage } from './pages/admin/AcademicsPage';
import { AcademicsRedirect, AdminRedirect } from './components/academics/AcademicsRedirect';
import { UsersPage } from './pages/admin/UsersPage';
import { SettingsPage } from './pages/admin/SettingsPage';
import { UserDetailPage } from './pages/admin/UserDetailPage';
import { CourseAttendanceDetailPage } from './pages/admin/CourseAttendanceDetailPage';
import { AttendanceAnalyticsPage } from './pages/admin/AttendanceAnalyticsPage';
import { SchoolAnalyticsPage } from './pages/admin/SchoolAnalyticsPage';
import { NpsAnalyticsPage } from './pages/admin/NpsAnalyticsPage';
import { InsightsPage, LegacyInsightsRedirect } from './pages/shared/InsightsPage';
import { AllStudentsPage } from './pages/admin/AllStudentsPage';
import { AllLecturersPage } from './pages/admin/AllLecturersPage';
import { BLEBeaconPage } from './pages/admin/BLEBeaconPage';
import { ClassroomsPage } from './pages/admin/ClassroomsPage';
import { BeaconHeatmapSimulatorPage } from './pages/admin/BeaconHeatmapSimulatorPage';
import { BeaconHealthPage } from './pages/admin/BeaconHealthPage';
import { DeviceVerificationPage } from './pages/admin/DeviceVerificationPage';
import { InvigilationPage } from './pages/admin/InvigilationPage';
import { LecturerPresencePage } from './pages/admin/LecturerPresencePage';
import { AttendanceOverviewPage } from './pages/admin/AttendanceOverviewPage';
import { LecturerDashboard } from './pages/lecturer/LecturerDashboard';
import { CemDashboardPage } from './pages/cem/CemDashboardPage';
import { CemCohortDetailPage } from './pages/cem/CemCohortDetailPage';
import { CemCohortPanelPage } from './pages/cem/CemCohortPanelPage';
import { CemFacilitiesPage } from './pages/cem/CemFacilitiesPage';
import { CoursesPage } from './pages/lecturer/CoursesPage';
import { ClassesPage } from './pages/lecturer/ClassesPage';
import { ClassChangesPage } from './pages/admin/ClassChangesPage';
import { ClassAttendancePage } from './pages/lecturer/ClassAttendancePage';
import { LiveAttendancePage } from './pages/lecturer/LiveAttendancePage';
import { ReportsPage } from './pages/lecturer/ReportsPage';
import { MessagesPage } from './pages/lecturer/MessagesPage';
import { AnnouncementsPage } from './pages/lecturer/AnnouncementsPage';
import { AdminMessagesPage } from './pages/admin/AdminMessagesPage';
import { FraudDetectionPage } from './pages/admin/FraudDetectionPage';
import { SchoolAdminsPage } from './pages/admin/SchoolAdminsPage';
import { SetupWizardPage } from './pages/admin/SetupWizardPage';
import { InstitutionSetupPage } from './pages/admin/InstitutionSetupPage';
import { TermsPage } from './pages/admin/TermsPage';
import { ProgramsPage } from './pages/admin/ProgramsPage';
import { CourseDetailPage } from './pages/admin/CourseDetailPage';
import { SystemAnnouncementsPage } from './pages/admin/SystemAnnouncementsPage';
import { FollowUpsPage } from './pages/admin/FollowUpsPage';
import { RequestFeedbackPage } from './pages/admin/RequestFeedbackPage';
import { FeedbackRedirectPage } from './pages/public/FeedbackRedirectPage';
import { VisitorPassPage } from './pages/public/VisitorPassPage';
import { EventsPage } from './pages/visitors/events/EventsPage';
import { NewEventPage } from './pages/visitors/events/NewEventPage';
import { EventPage } from './pages/visitors/events/EventPage';
import { DesignsPage } from './pages/visitors/events/DesignsPage';
import { InviteVisitorPage } from './pages/visitors/InviteVisitorPage';
import { OnSitePage as VisitorsOnSitePage } from './pages/visitors/OnSitePage';
import { HistoryPage as VisitorsHistoryPage } from './pages/visitors/HistoryPage';
import { InvitesPage as VisitorsInvitesPage } from './pages/visitors/InvitesPage';
import { AnalyticsPage as VisitorsAnalyticsPage } from './pages/visitors/AnalyticsPage';
import { ProfilesPage as VisitorsProfilesPage } from './pages/visitors/ProfilesPage';
import { VisitorSettingsPage } from './pages/visitors/VisitorSettingsPage';
import { BarrierPage } from './pages/visitors/BarrierPage';
import { GateTabletsPage } from './pages/visitors/GateTabletsPage';
import { GateOverviewPage } from './pages/visitors/gate/GateOverviewPage';
import { GateLivePage } from './pages/visitors/gate/GateLivePage';
import { GateDoorsPage } from './pages/visitors/gate/GateDoorsPage';
import { GatePeoplePage } from './pages/visitors/gate/GatePeoplePage';
import { GateFingerprintsPage } from './pages/visitors/gate/GateFingerprintsPage';
import { GateCodesPage } from './pages/visitors/gate/GateCodesPage';
import { GateAlertsPage, GateJobsPage, GateCheckPage, GateReportsPage } from './pages/visitors/gate/GateOpsPages';
import { PlatformGatePage } from './pages/platform/PlatformGatePage';
import { EmailPreferencesPage } from './pages/public/EmailPreferencesPage';
import { EmailActivityPage } from './pages/admin/EmailActivityPage';
import { SupportPage } from './pages/admin/SupportPage';
import { EscalationsPage } from './pages/admin/EscalationsPage';
import { FacilitiesQueuePage } from './pages/admin/FacilitiesQueuePage';
import { PeopleOrganizationPage } from './pages/admin/PeopleOrganizationPage';
import { IntegrationsPage } from './pages/admin/IntegrationsPage';
import { TaliPage } from './pages/tali/TaliPage';
import { StaffViewPage } from './pages/admin/StaffViewPage';
import { CemReportsPage } from './pages/admin/CemReportsPage';
import { CemCompletionPage } from './pages/cem/CemCompletionPage';
import { CemPerformancePage } from './pages/cem/CemPerformancePage';
import { CemOverviewPage } from './pages/cem/CemOverviewPage';
import { CemFeedbackPage } from './pages/cem/CemFeedbackPage';
import { AdminProgramDetailPage } from './pages/admin/AdminProgramDetailPage';
import { LegalPage } from './pages/LegalPage';
import { RouteErrorBoundary } from './components/RouteErrorBoundary';

// Learning checks — the no-phone page students open from email: its own small chunk.
const LearnPage = lazy(() => import('./pages/public/LearnPage'));

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <RouteErrorBoundary>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            {/* Sign in with Microsoft: where Microsoft sends the person back (sign-in, or a School Admin's connect). */}
            <Route path="/auth/microsoft" element={<MicrosoftCallbackPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/accept-invite" element={<ResetPasswordPage mode="invite" />} />
            {/* Unauthenticated — the email CTA in sendFeedbackRequestEmail links here. Students
                aren't dashboard users; this page's only job is bouncing into the mobile app's
                tcheck://feedback deep link (see FeedbackRedirectPage.tsx). */}
            <Route path="/feedback/:requestId" element={<FeedbackRedirectPage />} />
            {/* SBS Phase 9 — the link in optional emails; the token in the URL is the only credential. */}
            <Route path="/email-preferences" element={<EmailPreferencesPage />} />
            {/* Visitors — "View your pass", the link in a visitor's email; the random token is the only credential. */}
            <Route path="/pass/:qrToken" element={<VisitorPassPage />} />
            {/* Learning checks — the link emailed to students without the app; the random token is the only credential. */}
            <Route path="/learn/:webToken" element={<Suspense fallback={null}><LearnPage /></Suspense>} />
            <Route element={<DashboardLayout />}>
              {/* Admin routes (SUPER_ADMIN + SCHOOL_ADMIN) */}
              <Route path="/admin" element={<OverviewPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              {/* P10 (A7.1/A7.2) — the watchtower; Super Admin only (the API enforces it too). */}
              <Route element={<RequireSuperAdmin />}>
                <Route path="/platform" element={<PlatformHomePage />} />
                <Route path="/platform/institutions" element={<PlatformInstitutionsPage />} />
                {/* UAT §2 — the Schools editor merged into Institutions (tenant page → Settings). */}
                <Route path="/platform/schools" element={<Navigate to="/platform/institutions" replace />} />
                <Route path="/platform/institutions/:id" element={<PlatformTenantPage />} />
                <Route path="/platform/onboarding" element={<PlatformOnboardingPage />} />
                {/* UAT §5 — Onboarding → Open setup: the tenant's Institution Setup during its onboarding window. */}
                <Route path="/platform/setup/:schoolId" element={<InstitutionSetupPage />} />
                <Route path="/platform/billing" element={<PlatformBillingPage />} />
                <Route path="/platform/support" element={<SupportPage />} />
                <Route path="/platform/grants" element={<PlatformGrantsPage />} />
                {/* UAT F6 — the account a support session opens. */}
                <Route path="/platform/support-session" element={<PlatformSupportSessionPage />} />
                <Route path="/platform/fleet" element={<PlatformFleetPage />} />
                <Route path="/platform/analytics" element={<PlatformAnalyticsPage />} />
                {/* 11-05 — any school's analytics, numbers only (GET /platform/school-analytics). */}
                <Route path="/platform/school-analytics" element={<SchoolAnalyticsPage />} />
                <Route path="/platform/audit" element={<PlatformAuditPage />} />
                {/* 11-20 — every school's BioStar gate (GET /platform/biostar/*). */}
                <Route path="/platform/gate" element={<PlatformGatePage />} />
                <Route path="/platform/gate/:schoolId" element={<PlatformGatePage />} />
              </Route>
              <Route path="/admin/users" element={<UsersPage />} />
              <Route path="/admin/users/:id" element={<UserDetailPage />} />
              <Route path="/admin/users/:id/courses/:courseId" element={<CourseAttendanceDetailPage />} />
              <Route path="/admin/attendance-analytics" element={<AttendanceAnalyticsPage />} />
              <Route path="/admin/nps-analytics" element={<NpsAnalyticsPage />} />
              {/* SBS Phase 5 — role-scoped server-side; not under /feedback/* (that's the public deep-link redirect). */}
              <Route path="/insights" element={<InsightsPage />} />
              {/* TALI — the school's assistant; what shows is decided by /insights/access. */}
              <Route path="/tali" element={<TaliPage />} />
              <Route path="/insights/feedback" element={<LegacyInsightsRedirect tab="feedback" />} />
              {/* SBS Phase 6 — Reports & Executive Intelligence (role-scoped server-side). */}
              <Route path="/insights/reports" element={<LegacyInsightsRedirect tab="overview" />} />
              {/* P11 (A8.5) — the granted, aggregate-only institution-group view (VC / DVC / Dean). */}
              <Route path="/insights/group" element={<GroupViewPage />} />
              <Route path="/admin/students" element={<AllStudentsPage />} />
              <Route path="/admin/lecturers" element={<AllLecturersPage />} />
              <Route path="/admin/lecturer-presence" element={<LecturerPresencePage />} />
              <Route path="/admin/attendance-overview" element={<AttendanceOverviewPage />} />
              <Route path="/admin/fraud-detection" element={<FraudDetectionPage />} />
              {/* UAT (09-29): school-wide rules are the School Admin's alone (PUT /schools/:id refuses others). */}
              <Route element={<RequireRole roles={['SCHOOL_ADMIN']} />}>
                <Route path="/admin/settings" element={<SettingsPage />} />
                {/* 11-02 — this school's whole audit trail (GET /audit/events is School Admin only). */}
                <Route path="/admin/audit" element={<AuditLogPage />} />
                {/* 11-05 — the Moi-style Analytics page for this school (GET /school-analytics is School Admin only). */}
                <Route path="/admin/analytics" element={<SchoolAnalyticsPage />} />
              </Route>
              <Route path="/admin/system-announcements" element={<SystemAnnouncementsPage />} />
              <Route path="/follow-ups" element={<FollowUpsPage />} />
              <Route path="/admin/request-feedback" element={<RequestFeedbackPage />} />
              <Route path="/admin/support" element={<SupportPage />} />
              {/* SCHOOL_ADMIN is scoped to their own school's beacons; SUPER_ADMIN sees/manages all (beacon.service.ts enforces this) */}
              <Route path="/admin/beacons" element={<BLEBeaconPage />} />
              {/* Same school-scoping as beacons above (academic.service.ts's listClassrooms) */}
              <Route path="/admin/classrooms" element={<ClassroomsPage />} />
              {/* Same beacon-scoping rules as above — the simulator loads/saves via the same /beacons endpoints */}
              <Route path="/admin/beacon-heatmap" element={<BeaconHeatmapSimulatorPage />} />
              <Route path="/admin/beacon-health" element={<BeaconHealthPage />} />
              {/* SCHOOL_ADMIN sees/adds additional school admins for their own school only; SUPER_ADMIN sees/manages all (user.controller.ts + user.service.ts enforce this) */}
              <Route path="/admin/school-admins" element={<SchoolAdminsPage />} />
              <Route path="/admin/people" element={<PeopleOrganizationPage />} />
              {/* Cross-CEM oversight — server-side gate (cem.routes.ts) is the source of truth:
                  SUPER_ADMIN, SCHOOL_ADMIN, DEAN, VC, DVC, HOD. */}
              <Route path="/admin/cem-reports" element={<CemReportsPage />} />
              {/* "Click a programme, see everything about it" — same server-side gate as
                  GET /cem/programs/:cohortId (cem.routes.ts). */}
              <Route path="/admin/programs/:cohortId" element={<AdminProgramDetailPage />} />
              {/* The two old pages were merged (QA plan Phase 11) — keep their URLs working. */}
              <Route path="/admin/roles-permissions" element={<Navigate to="/admin/people" replace />} />
              <Route path="/staff" element={<StaffViewPage />} />
              <Route path="/admin/org-units" element={<Navigate to="/admin/people" replace />} />
              {/* P6: admins use Institution Setup; leadership roles keep the old wizard until it is retired. */}
              <Route path="/admin/setup" element={<InstitutionSetupPage />} />
              <Route path="/admin/setup-wizard" element={<AdminRedirect to="/admin/setup" fallback={<SetupWizardPage />} />} />
              {/* P5 (A4): the School Admin's Academics area. The old pages redirect into its tabs; Terms and
                  Training pipelines also serve leadership / lecturer menus, so only admins are redirected. */}
              <Route path="/admin/academics" element={<AcademicsPage />} />
              <Route path="/admin/terms" element={<AcademicsRedirect tab="calendar" fallback={<TermsPage />} />} />
              <Route path="/admin/programs" element={<AcademicsRedirect tab="pipelines" fallback={<ProgramsPage />} />} />
              <Route path="/admin/levels" element={<Navigate to="/admin/academics?tab=levels" replace />} />
              <Route path="/admin/majors" element={<Navigate to="/admin/academics?tab=programmes" replace />} />
              <Route path="/admin/course-assignments" element={<Navigate to="/admin/academics?tab=course-links" replace />} />
              <Route path="/admin/cohorts" element={<Navigate to="/admin/academics?tab=cohorts" replace />} />
              <Route path="/admin/courses/:courseId" element={<CourseDetailPage />} />
              {/* SUPER_ADMIN + SCHOOL_ADMIN (integration.routes.ts enforces this; a school admin is scoped to their own school) */}
              <Route path="/admin/integrations" element={<IntegrationsPage />} />
              <Route path="/admin/email-activity" element={<EmailActivityPage />} />

              {/* SUPER_ADMIN-only routes */}
              <Route element={<RequireSuperAdmin />}>
                <Route path="/admin/schools" element={<Navigate to="/platform/institutions" replace />} />
              </Route>

              {/* FIXED: was grouped under RequireSuperAdmin above, but message.routes.ts's
                  /admin/conversations, /flags etc. use requireRole('SCHOOL_ADMIN') and
                  deliberately EXCLUDE SUPER_ADMIN ("the platform must never read tenant message
                  content" — message.routes.ts) — the page was unreachable by anyone: SUPER_ADMIN
                  could load it but every API call 403'd, and SCHOOL_ADMIN (who the
                  backend allows) were redirected away before reaching it. No sidebar link existed
                  either (see Sidebar.tsx's SCHOOL_ADMIN entry). */}
              {/* UAT F24 — the CEM Manager oversees their own CEMs' direct chats (server-scoped). */}
              <Route element={<RequireRole roles={['SCHOOL_ADMIN', 'CEM_MANAGER']} />}>
                <Route path="/admin/messages" element={<AdminMessagesPage />} />
              </Route>

              {/* Lecturer dashboard */}
              <Route path="/lecturer" element={<LecturerDashboard />} />
              {/* Outline B3 — CEM's own dashboard, first sidebar item and post-login landing page */}
              <Route path="/cem" element={<CemDashboardPage />} />
              <Route path="/cem/facilities" element={<CemFacilitiesPage />} />
              <Route path="/cem/cohorts/:cohortId" element={<CemCohortDetailPage />} />
              <Route path="/cem/performance" element={<CemPerformancePage />} />
              <Route path="/cem/feedback" element={<CemFeedbackPage />} />
              <Route path="/cem/cohorts/:cohortId/completion" element={<CemCompletionPage />} />
              <Route path="/cem/cohorts/:cohortId/:panel" element={<CemCohortPanelPage />} />
              {/* P9 (D-11.8) — CEM Manager board; cemTeam.routes.ts admits exactly these roles */}
              <Route element={<RequireRole roles={['SUPER_ADMIN', 'SCHOOL_ADMIN', 'CEM_MANAGER']} />}>
                <Route path="/cem-team" element={<CemTeamPage />} />
                {/* SBS (5 Nov) — one CEM at a glance for their Head of CEM. */}
                <Route path="/cem-team/cems/:cemId" element={<CemOverviewPage />} />
              </Route>
              <Route path="/announcements" element={<AnnouncementsPage />} />

              {/* Visitors (2026-11-13) — "Invite a visitor" for any staff member the school allows (visitor.routes.ts
                  checks the role and the school's whoCanInvite); the Visitors section for ICT Admin and School Admin. */}
              <Route path="/visitors/invite" element={<InviteVisitorPage />} />
              {/* Events & badges (2026-11-29) — the server admits ICT, School Admin and the school's events team. */}
              <Route path="/visitors/events" element={<EventsPage />} />
              <Route path="/visitors/events/new" element={<NewEventPage />} />
              <Route path="/visitors/events/designs" element={<DesignsPage />} />
              <Route path="/visitors/events/:id" element={<EventPage />} />
              <Route element={<RequireRole roles={['SCHOOL_ADMIN', 'ICT_ADMIN']} />}>
                <Route path="/visitors" element={<Navigate to="/visitors/on-site" replace />} />
                <Route path="/visitors/on-site" element={<VisitorsOnSitePage />} />
                <Route path="/visitors/history" element={<VisitorsHistoryPage />} />
                <Route path="/visitors/invites" element={<VisitorsInvitesPage />} />
                <Route path="/visitors/analytics" element={<VisitorsAnalyticsPage />} />
                <Route path="/visitors/profiles" element={<VisitorsProfilesPage />} />
                <Route path="/visitors/settings" element={<VisitorSettingsPage />} />
                <Route path="/visitors/tablets" element={<GateTabletsPage />} />
                <Route path="/visitors/staff" element={<Navigate to="/visitors/tablets" replace />} />
                <Route path="/visitors/barrier" element={<BarrierPage />} />
                {/* Gate access (2026-11-20) — BioStar doors, scans, people, fingerprints, alerts (/visitors/biostar/*). */}
                <Route path="/visitors/gate" element={<GateOverviewPage />} />
                <Route path="/visitors/gate/live" element={<GateLivePage />} />
                <Route path="/visitors/gate/doors" element={<GateDoorsPage />} />
                <Route path="/visitors/gate/people" element={<GatePeoplePage />} />
                <Route path="/visitors/gate/people/:id" element={<GatePeoplePage />} />
                <Route path="/visitors/gate/fingerprints" element={<GateFingerprintsPage />} />
                <Route path="/visitors/gate/codes" element={<GateCodesPage />} />
                <Route path="/visitors/gate/alerts" element={<GateAlertsPage />} />
                <Route path="/visitors/gate/jobs" element={<GateJobsPage />} />
                <Route path="/visitors/gate/check" element={<GateCheckPage />} />
                <Route path="/visitors/gate/reports" element={<GateReportsPage />} />
              </Route>

              {/* Shared routes (admin and lecturer) */}
              <Route path="/courses" element={<CoursesPage />} />
              <Route path="/classes" element={<ClassesPage />} />
              <Route path="/class-changes" element={<ClassChangesPage />} />
              <Route path="/attendance" element={<ClassAttendancePage />} />
              <Route path="/attendance/course/:courseId" element={<ClassAttendancePage />} />
              <Route path="/attendance/:classId" element={<ClassAttendancePage />} />
              <Route path="/live" element={<LiveAttendancePage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/messages" element={<MessagesPage />} />
              {/* SUPER_ADMIN + LECTURER (device.routes.ts enforces this on the backend; a lecturer is scoped to their own students) */}
              <Route path="/admin/device-verification" element={<DeviceVerificationPage />} />
              {/* SUPER_ADMIN + SCHOOL_ADMIN + LECTURER (attendance.routes.ts enforces this; a lecturer is scoped to their own students) */}
              <Route path="/admin/invigilation" element={<InvigilationPage />} />
              {/* SUPER_ADMIN + SCHOOL_ADMIN + LECTURER (escalation.routes.ts enforces this; a lecturer is scoped to their own classes) */}
              <Route path="/admin/escalations" element={<EscalationsPage />} />
              {/* SUPER_ADMIN + SCHOOL_ADMIN + LECTURER (facilityTicket.routes.ts enforces
                  this; a lecturer sees their own claim + unclaimed tickets at their school) */}
              <Route path="/admin/facilities" element={<FacilitiesQueuePage />} />
              <Route path="/legal" element={<LegalPage />} />
              <Route path="/settings/compliance" element={<LegalPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
          </RouteErrorBoundary>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
