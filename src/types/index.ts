import type { RoleName, CanonicalScopeLevel } from '../shared/roles';
import type { LearningCheckSettings } from '../lib/learningChecks';
/** P2 — every role is defined once, in shared/roles.ts (a byte-identical copy of the server's). */
export type Role = RoleName;

/** See server/prisma/schema.prisma's Permission enum comment — a permission means the same thing
 * regardless of which surface (mobile or dashboard) the holder is on. */
export type Permission =
  | 'MOBILE_ACCESS' | 'DASHBOARD_ACCESS'
  // Action Engine and Follow-ups (2026-10-21).
  | 'USE_TALI_ACTIONS' | 'WORK_FOLLOW_UPS' | 'ASSIGN_FOLLOW_UPS' | 'VIEW_SENSITIVE_NOTES'
  | 'MANAGE_USERS' | 'MANAGE_SCHOOL_SETTINGS' | 'MANAGE_COURSES' | 'MANAGE_ANNOUNCEMENTS' | 'VIEW_ANALYTICS' | 'MANAGE_TICKETS'
  | 'VIEW_BIRTHDAYS' | 'VIEW_BLE_CHECKINS' | 'VIEW_MANUAL_CHECKINS' | 'MANUAL_CHECK_IN' | 'MESSAGING'
  | 'BROADCAST_STUDENTS_APPROVED' | 'BROADCAST_CLASS_SCHEDULE'
  // Executive onboarding journey (School.features.onboardingJourney) — program-start welcome,
  // materials-ready, free-form updates, and on-demand feedback requests.
  | 'BROADCAST_PROGRAM_WELCOME' | 'BROADCAST_MATERIALS_READY' | 'BROADCAST_UPDATE' | 'REQUEST_FEEDBACK'
  | 'VIEW_ANALYTICS_DEMOGRAPHICS'
  | 'MANAGE_MATERIALS'
  // Sidebar-scoped view/manage pairs — see server's Permission enum comment for each.
  | 'VIEW_LIVE_ATTENDANCE' | 'VIEW_REPORTS'
  | 'VIEW_ESCALATIONS' | 'MANAGE_ESCALATIONS'
  | 'VIEW_FACILITIES' | 'MANAGE_FACILITY_TICKETS'
  | 'VIEW_INVIGILATION' | 'MANAGE_INVIGILATION'
  | 'VIEW_DEVICE_VERIFICATION' | 'MANAGE_DEVICE_VERIFICATION'
  | 'VIEW_FRAUD_DETECTION'
  // P9 — CEM Manager board + CEM assignments.
  | 'VIEW_CEM_TEAM' | 'MANAGE_CEM_ASSIGNMENTS';

/** A school-defined named bundle of Permissions — see server's CustomRole model doc comment.
 * Editing `permissions` here changes what every holder can do immediately. */
export interface CustomRole {
  id: string;
  schoolId: string;
  name: string;
  permissions: Permission[];
  /** UI hint only — which account type this role is meant for (LECTURER or
   * CLIENT_EXPERIENCE_MANAGER), or null/undefined for "either". Narrows the "New User" form's
   * custom-role dropdown to roles that actually make sense for the account type just picked. */
  appliesTo?: 'LECTURER' | 'CLIENT_EXPERIENCE_MANAGER' | 'STAFF' | null;
  /** P4 — set on the built-in presets every school ships with (LECTURER_DEFAULT, FRONT_DESK, …). */
  presetKey?: string | null;
  description?: string | null;
  isPreset?: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { users: number };
}

export interface StaffCourseAssignment {
  id: string;
  userId: string;
  courseId: string;
  course?: Pick<Course, 'id' | 'name' | 'code'>;
}

/** Stored values: the P2 canonical names plus UNIVERSITY/SCHOOL, still read as aliases of TENANT. */
export type ScopeLevel = CanonicalScopeLevel | 'UNIVERSITY' | 'SCHOOL';
export type OrgUnitLevel = 'DIVISION' | 'FACULTY' | 'DEPARTMENT' | 'SUB_DEPARTMENT';

export interface OrgUnit {
  id: string;
  schoolId: string;
  parentId: string | null;
  parent?: Pick<OrgUnit, 'id' | 'name' | 'level'> | null;
  level: OrgUnitLevel;
  name: string;
  createdAt: string;
  updatedAt: string;
  _count?: { children: number; users: number };
}
export type UserStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'DEACTIVATED' | 'DELETED';
/** CORRECTION (F5): added by staff after the class, never a real check-in. */
export type CheckInType = 'BLE' | 'QR' | 'MANUAL' | 'ONLINE' | 'CORRECTION';

export interface SchoolFeatures {
  anonymousChat?: boolean;
  biometricStrictMode?: boolean;
  broadcasts?: boolean;
  faceIdCheckIn?: boolean;
  dwellTimeTracking?: boolean;
  messaging?: boolean;
  execEdSuite?: boolean;
  onboardingJourney?: boolean;
  /** Opt-out — the "Tell Us About You" progressive-profiling prompt (gender/DOB/etc.) students
   * are asked once after baseline capture. Off stops asking students who haven't answered yet;
   * already-answered students are untouched. */
  profileCompletionPrompt?: boolean;
  /** TALI on for the school (platform only); the School Admin then switches staff / student TALI. */
  insights?: boolean;
  /** Opt-in (training schools) — the "Move students" action on Academics → Cohorts. */
  cohortMoves?: boolean;
  /** Opt-in (F4) — cancel / move / switch-online on Classes (editors and the class's lecturer), listed on Class changes. */
  classChanges?: boolean;
  /** Opt-in (Visitors) — staff invite visitors, the guard tablet checks them in, ICT sees the Visitors section. */
  visitors?: boolean;
  /** Opt-in (Learning checks, 15 Nov) — needs `insights` on too; off hides every part of it. */
  learningChecks?: boolean;
  /** The school's Learning checks settings (JSON); absent = the defaults. */
  learningCheckSettings?: Partial<LearningCheckSettings>;
  /** Opt-in (2026-11-29) — conferences with printed badges under Visitors → Events & badges. */
  visitorEvents?: boolean;
  /** Opt-in — leaders the School Admin chooses get a weekly or monthly email of the numbers (Reports → Leadership digest). */
  leadershipDigest?: boolean;
  /** Opt-out (Products) — Tcheck itself. False = a visitors-only organisation (lib/products.ts). */
  tcheck?: boolean;
}

export type AttendanceMode = 'CALENDAR_BASED' | 'STAGE_BASED';

export interface School {
  id: string;
  name: string;
  code: string;
  color: string;
  lateThresholdMinutes?: number;
  extremelyLateThresholdMinutes?: number;
  attendanceThreshold?: number;
  allowManualLecturerOverride?: boolean;
  /** SBS Phase 9 — IANA zone for email times; null = Africa/Nairobi. */
  timezone?: string | null;
  features?: SchoolFeatures;
  // Parent institution name (e.g. "Strathmore University" for SBS). Schools sharing this value
  // are grouped on mobile into a university → tenant-grid picker (SchoolSelectionView), but only
  // once at least one of them has execEdSuite on — see execEdInstitutions there. Otherwise purely
  // informational.
  institutionName?: string | null;
  // Calendar-scheduled (default) vs. stage-based progression (Program/Module pipeline, no
  // calendar at all — see Program/Module below).
  attendanceMode?: AttendanceMode;
  /** P8 (A8.2) — the Institution group (a real relation). */
  institution?: { id: string; name: string } | null;
  institutionId?: string | null;
  // Set only for schools on isolated, separately-provisioned backend infrastructure (e.g. the
  // Moi Pilot). Null/undefined means this school lives on the default shared backend.
  apiBaseUrl?: string | null;
  createdAt: string;
}

export type ProgramTemplate = 'COFFEE_ONLY' | 'BARTENDING_ONLY' | 'COMBINED';
export type ModuleStatus = 'LOCKED' | 'ACTIVE' | 'COMPLETED';

export interface Program {
  id: string;
  name: string;
  schoolId: string;
  template: ProgramTemplate;
  theoryCourseId?: string | null;
  theoryCourse?: Pick<Course, 'id' | 'name' | 'code'> | null;
  coffeeCourseId?: string | null;
  coffeeCourse?: Pick<Course, 'id' | 'name' | 'code'> | null;
  bartendingCourseId?: string | null;
  bartendingCourse?: Pick<Course, 'id' | 'name' | 'code'> | null;
  createdAt: string;
  updatedAt: string;
  _count?: { enrollments: number };
}

export interface ProgramModule {
  id: string;
  programEnrollmentId: string;
  name: string;
  sequenceOrder: number;
  status: ModuleStatus;
  beaconUUID: string;
  beaconMajor: number;
  beaconMinor: number;
  rssiThreshold: number;
  sessionsTarget: number;
  classId?: string | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudentModules {
  program: Pick<Program, 'id' | 'name' | 'template'>;
  modules: ProgramModule[];
}

export interface Term {
  id: string;
  schoolId: string;
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  createdAt: string;
}

export type AwardLevel = 'CERTIFICATE' | 'DIPLOMA' | 'BACHELOR' | 'POSTGRAD_DIPLOMA' | 'MASTERS' | 'PHD' | 'EXECUTIVE' | 'OTHER';
export type CohortMode = 'FULL_TIME' | 'PART_TIME' | 'EVENING' | 'WEEKEND' | 'DISTANCE' | 'EXECUTIVE';
export type CohortStatus = 'PLANNED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
export type CohortMemberStatus = 'ACTIVE' | 'DEFERRED' | 'COMPLETED' | 'WITHDRAWN';

/** UI label "Programme" (P5, A4). */
export interface Major {
  id: string;
  name: string;
  code: string;
  schoolId: string;
  school?: School;
  orgUnitId?: string | null;
  orgUnit?: { id: string; name: string; level: string } | null;
  awardLevel?: AwardLevel | null;
  durationMonths?: number | null;
  isActive?: boolean;
  /** P9 (A8.3) — executive education: pillar, market tier label, delivery format. */
  offering?: 'OPEN' | 'CUSTOM' | null;
  tier?: string | null;
  format?: string | null;
  _count?: { cohorts: number; courses: number };
}

export interface Campus { id: string; schoolId: string; name: string; code?: string | null; isActive: boolean; _count?: { cohorts: number } }

export interface CohortMember {
  cohortId: string;
  userId: string;
  status: CohortMemberStatus;
  joinedAt: string;
  leftAt?: string | null;
  yearOfStudy?: number | null;
  user: { id: string; firstName: string; lastName: string; email: string; studentId?: string | null; status: string };
}

export interface AuditEvent {
  id: string; at: string; actorId?: string | null; actorRole: string; actorName?: string | null; action: string;
  entityType: string; entityId: string; subjectUserId?: string | null; cohortId?: string | null;
  before?: Record<string, unknown> | null; after?: Record<string, unknown> | null; reason?: string | null;
}

export interface LastChanged { at: string; action: string; actorName: string | null }

export interface Cohort {
  id: string;
  name: string;
  year: number;
  schoolId: string;
  school?: School;
  /** execEdSuite-only Client Experience Manager assignment (SBS Comms & Concierge plan). */
  assignedCemId?: string | null;
  assignedCem?: User | null;
  /** P5 (A4) — intake structure. */
  majorId?: string | null;
  major?: { id: string; name: string; code: string } | null;
  /** Active + deferred members (the list endpoint); `_count.members` counts every membership ever. */
  currentMembers?: number;
  campusId?: string | null;
  campus?: { id: string; name: string } | null;
  startDate?: string | null;
  endDate?: string | null;
  mode?: CohortMode | null;
  status?: CohortStatus;
  clientOrganisation?: string | null;
  _count?: { members: number };
}

export interface Level {
  id: string;
  name: string;
  schoolId: string;
  school?: School;
}

/// A physical room a Beacon can be assigned to — see server's Classroom model doc comment.
export interface Classroom {
  id: string;
  name: string;
  schoolId: string;
  school?: School;
  description?: string | null;
  /** Seats (optional): Reports use it for how full the room runs. */
  capacity?: number | null;
  createdAt: string;
  updatedAt: string;
  _count?: { beacons: number };
}

export interface User {
  id: string;
  email: string;
  /** True until the account has accepted the *current* terms version (QA plan Phase 21). */
  termsRequired?: boolean;
  currentTermsVersion?: string;
  termsAcceptedAt?: string | null;
  firstName: string;
  lastName: string;
  studentId?: string;
  role: Role;
  status: UserStatus;
  avatarUrl?: string;
  schoolId?: string;
  school?: School;
  createdAt: string;
  updatedAt?: string;
  deactivatedAt?: string | null;
  /** LECTURER only — grants exam-QR-scanner access without a separate INVIGILATOR account. */
  canInvigilate?: boolean;
  /** Always the *effective* set — a CustomRole, if assigned, wins outright over these (see
   * server's resolveEffectivePermissions). Empty for every role that predates this feature. */
  permissions?: Permission[];
  customRoleId?: string | null;
  customRoleName?: string | null;
  /** P8 (A8.4) — every tenant this person belongs to (home first); the active one is `schoolId`. */
  memberships?: { schoolId: string; schoolName: string; institution: { id: string; name: string } | null; role: Role; isHome: boolean; membershipId: string | null }[];
  /** P4 — which built-in preset the role is (LECTURER_DEFAULT, FRONT_DESK, …), null for a school's own role. */
  customRolePresetKey?: string | null;
  /** P4 Adjust Access — ticks that differ from the person's preset/role. */
  permissionAdditions?: Permission[];
  permissionRemovals?: Permission[];
  /** Executive onboarding journey (School.features.onboardingJourney) — 25/50/75/100, derived
   * server-side from status/baselineCapturedAt/profileCompletedAt. Only meaningful for STUDENT;
   * only worth displaying when the school has the feature on. */
  onboardingProgress?: number;
  /** Enterprise hierarchy tiers only — undefined/default for every legacy role. */
  scopeLevel?: ScopeLevel;
  orgUnitId?: string | null;
  isActingHod?: boolean;
  /** Executive Ed progressive profiling — captured once via a post-baseline-capture mobile
   * prompt (STUDENT only), never a signup-time requirement. All optional even for accounts that
   * have completed the prompt, since every field can be skipped individually. */
  gender?: string | null;
  nationality?: string | null;
  jobTitle?: string | null;
  company?: string | null;
  dateOfBirth?: string | null;
  profileCompletedAt?: string | null;
  /** SBS Phase 1 — birthday shared without the year: `dateOfBirth`'s year is a placeholder (2000)
   * and must never be displayed or used as an age. */
  dobYearOmitted?: boolean;
  /** SBS Phase 1 consent (execEdSuite schools): null = not asked yet, true = opted in, false = opted out. */
  chatroomConsent?: boolean | null;
  chatroomConsentAt?: string | null;
  networkingConsent?: boolean | null;
  networkingConsentAt?: string | null;
  /** True when gender/nationality read null only because the viewer's tier can't see them (see
   * server's maskDemographics), not because the student never shared them — only ever set on the
   * /users/:id detail response. */
  demographicsMasked?: boolean;
  _count?: {
    enrollments: number;
    attendances: number;
    taughtCourses: number;
  };
}

export interface UserDetail extends User {
  enrollments?: {
    courseId: string;
    course: Course;
  }[];
  taughtCourses?: (Course & { termId: string | null; termName: string | null; termStatus: 'ACTIVE' | 'ARCHIVED' | null; attendanceRate: number })[];
  attendances?: AttendanceRecord[];
  courseStats?: {
    courseId: string;
    courseName: string;
    total: number;
    attended: number;
    percentage: number;
  }[];
  biometricLockEnabled?: boolean;
  biometricLockInvalidatedAt?: string | null;
  boundDeviceId?: string | null;
  boundDeviceModel?: string | null;
  deviceBoundAt?: string | null;
  pendingDeviceId?: string | null;
  pendingDeviceModel?: string | null;
  pendingDeviceRegisteredAt?: string | null;
  pendingDeviceReason?: DeviceChangeReason | null;
  pendingDeviceNote?: string | null;
  /** The set that actually governs access — CustomRole wins outright over `permissions` when
   * assigned (see resolveEffectivePermissions). Only ever populated on this detail response. */
  effectivePermissions?: Permission[];
  orgUnit?: { id: string; name: string; level: string } | null;
  externalIdentifiers?: { provider: 'CANVAS' | 'MOODLE' | 'SALESFORCE'; externalId: string; createdAt: string }[];
  // Security/compliance fields — every scalar on User comes through this endpoint already;
  // these are the ones not otherwise surfaced anywhere in the dashboard yet.
  tamperFlag?: boolean;
  tamperFlaggedAt?: string | null;
  termsAccepted?: boolean;
  termsAcceptedAt?: string | null;
  termsVersion?: string | null;
  authMode?: 'UNENROLLED' | 'BIOMETRIC_LOCK' | 'LIVE_SELFIE' | 'DEVICE_BOUND' | string;
  claimedAt?: string | null;
  requiresBaselineRetake?: boolean;
  baselineCapturedAt?: string | null;
}

export type DeviceChangeReason = 'LOST_PHONE' | 'NEW_PHONE' | 'DAMAGED' | 'STOLEN' | 'OTHER';

export interface PendingDeviceBinding {
  id: string;
  firstName: string;
  lastName: string;
  studentId: string;
  email: string;
  deviceId: string;
  deviceModel: string;
  createdAt: string;
  reason: DeviceChangeReason | null;
  note: string | null;
  /** Present only for change requests (student already had a device bound before this one). */
  currentDeviceModel: string | null;
}

export interface DeviceSecurityEvent {
  id: string;
  type: 'CONFLICT_BLOCKED' | 'CHANGE_REQUESTED' | 'APPROVED' | 'DENIED' | 'TAMPER_DEMOTION';
  deviceId: string | null;
  deviceModel: string | null;
  reason: DeviceChangeReason | null;
  note: string | null;
  createdAt: string;
  user: { id: string; firstName: string; lastName: string; studentId: string | null };
  conflictingUser: { id: string; firstName: string; lastName: string; studentId: string | null } | null;
}

export interface SchoolStats {
  id: string;
  name: string;
  code: string;
  color: string;
  totalStudents: number;
  totalLecturers: number;
  totalCourses: number;
  pendingApprovals: number;
  pendingDeviceRequests: number;
  todayCheckins: number;
  openTickets: number;
}

export interface Beacon {
  id: string;
  uuid: string;
  name: string;
  major: number;
  minor: number;
  rssiThreshold: number;
  location?: string;
  description?: string;
  isActive: boolean;
  schoolId?: string | null;
  school?: School | null;
  classroomId?: string | null;
  classroom?: Pick<Classroom, 'id' | 'name'> | null;
  batteryLevel?: number | null;
  lastSeenAt?: string | null;
  createdAt: string;
  updatedAt: string;
  courses?: Pick<Course, 'id' | 'name' | 'code'>[];
  // Physical room layout + RF calibration — set once via the admin Heatmap Simulator's "Apply to
  // a Real Beacon" action. Null on any of these means this beacon has never been placed.
  roomWidthM?: number | null;
  roomLengthM?: number | null;
  ceilingHeightM?: number | null;
  xPosition?: number | null;
  yPosition?: number | null;
  rssiAt1m?: number | null;
  pathLossExponent?: number | null;
}

export interface Course {
  id: string;
  name: string;
  code: string;
  schoolId: string;
  school?: School;
  lecturerId: string;
  lecturer?: Pick<User, 'id' | 'firstName' | 'lastName'>;
  room?: string;
  beaconId?: string;
  beacon?: Pick<Beacon, 'id' | 'uuid' | 'name' | 'major' | 'minor' | 'rssiThreshold'>;
  /// Full multi-beacon set (large room, weak single-beacon coverage) — independent of the legacy
  /// single beaconId/beacon above.
  courseBeacons?: { beacon: Pick<Beacon, 'id' | 'uuid' | 'name' | 'major' | 'minor' | 'rssiThreshold'> }[];
  orgUnitId?: string | null;
  orgUnit?: Pick<OrgUnit, 'id' | 'name' | 'level'> | null;
  /** P9 (A8.3) — executive-education module block label. */
  moduleBlock?: string | null;
  _count?: { enrollments: number; classes: number };
  enrollments?: { user: Pick<User, 'id' | 'firstName' | 'lastName' | 'studentId'> }[];
  classes?: ClassSession[];
  majors?: { major: Major }[];
  cohorts?: { cohort: Cohort }[];
  levels?: { level: Level }[];
  /// Pre-filtered server-side to CLIENT_EXPERIENCE_MANAGER rows only (StaffCourseAssignment also
  /// holds a LECTURER's own extra-course grants) — which CEM(s) this course is directly assigned
  /// to via PUT/DELETE /courses/:id/cem/:userId, independent of any Cohort.assignedCemId.
  staffAssignments?: { userId: string; user: Pick<User, 'id' | 'firstName' | 'lastName' | 'email'> }[];
}

export interface ClassSession {
  id: string;
  courseId: string;
  course?: Course;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  room?: string;
  beaconUUID: string;
  beaconMajor: number;
  beaconMinor: number;
  rssiThreshold: number;
  checkInStart?: string;
  checkInEnd?: string;
  /** SBS Phase 4 explicit check-out window; null = legacy rule (no earliest time, deadline = end). */
  checkOutStart?: string | null;
  checkOutEnd?: string | null;
  lateThresholdMinutes?: number | null;
  extremelyLateThresholdMinutes?: number | null;
  isActive: boolean;
  isOnline?: boolean;
  classroomId?: string | null;
  /** F4 — cancelled, kept on record (isActive false). */
  cancelledAt?: string | null;
  cancelReason?: string | null;
  /** F4 — the last move, and where/when it was before. */
  movedAt?: string | null;
  movedFrom?: { startTime: string; endTime: string; room: string | null; classroomId: string | null } | null;
  _count?: { attendances: number };
  attendances?: AttendanceRecord[];
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  user?: Pick<User, 'id' | 'firstName' | 'lastName' | 'studentId' | 'avatarUrl'>;
  classId: string;
  class?: ClassSession;
  checkInAt: string;
  checkOutAt?: string;
  beaconRSSI?: number;
  // Dwell-averaged reading (AttendanceVerification.avgRssi) — more accurate than the single-point
  // beaconRSSI above for placing this student's real signal on the Room Signal Map; null for
  // QR/manual/online check-ins, which never touch a beacon.
  avgRssi?: number | null;
  // This student's most recent FAILED attempt's avgRssi before they eventually checked in, if
  // any — deliberately just the one most recent reading (not every tap) to keep the roster
  // readable. Null if they never had a failed attempt logged.
  lastFailedAvgRssi?: number | null;
  checkInType: CheckInType;
  checkedInBy?: string;
  status: string;
  /** Derived server-side; MANUAL = lecturer-marked, no on-time/late verdict (SBS Phase 4). */
  punctuality?: Punctuality;
  deltaMinutes?: number;
  /** Derived server-side; missing check-out is a view, never an attendance status. */
  checkOutState?: CheckOutState | null;
  /** INCOMPLETE = checked in, never checked out, window closed → not attended. */
  outcome?: AttendanceOutcome | null;
}

export type Punctuality = 'ON_TIME' | 'LATE' | 'EXTREMELY_LATE' | 'MANUAL';
export type CheckOutState = 'CHECKED_OUT' | 'OPEN' | 'MISSING';
export type AttendanceOutcome = 'ATTENDED' | 'INCOMPLETE';

export interface CourseAttendanceSession {
  classId: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  room: string | null;
  isOnline: boolean;
  attended: boolean;
  checkInAt: string | null;
  checkOutAt: string | null;
  checkInType: string | null;
  status: string;
  deviceId: string | null;
  deviceModel: string | null;
  deviceOSVersion: string | null;
  verificationMethod: string | null;
}

/** GET /users/:id/courses/:courseId/attendance — session-by-session drill-down for one student. */
export interface CourseAttendanceDetail {
  student: Pick<User, 'id' | 'firstName' | 'lastName' | 'studentId'>;
  course: { id: string; name: string; code: string };
  totalSessions: number;
  attended: number;
  percentage: number;
  sessions: CourseAttendanceSession[];
}

export interface ClassAttendanceDetail {
  classInfo: {
    id: string;
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    room?: string;
    courseName: string;
    courseCode: string;
    /** The unit's id, where the server sends it (Learning checks uses it for "Always wait for me"). */
    courseId?: string;
    allowManualLecturerOverride: boolean;
    isOnline?: boolean;
    checkInStart?: string | null;
    checkInEnd?: string | null;
    checkOutStart?: string | null;
    checkOutEnd?: string | null;
    // The specific physical Beacon backing this class's check-ins, resolved server-side by
    // matching (uuid, major, minor) — null if no matching Beacon row exists (e.g. an ad-hoc
    // class beacon that was never registered in the Beacon Manager).
    beacon?: Pick<
      Beacon,
      'id' | 'name' | 'roomWidthM' | 'roomLengthM' | 'ceilingHeightM' | 'xPosition' | 'yPosition' | 'rssiThreshold' | 'rssiAt1m' | 'pathLossExponent'
    > | null;
    // Present only when this class is a stage-based Program's Module — lets the roster show a
    // "Promote to Next Stage" action for that module's one enrolled student.
    module?: { id: string; status: ModuleStatus; sequenceOrder: number; studentId: string } | null;
  };
  totalEnrolled: number;
  /** Every check-in, complete or not. */
  totalCheckedIn: number;
  /** Check-ins that count as attended (older servers omit it — fall back to totalCheckedIn). */
  totalAttended?: number;
  /** Checked in, never checked out, window closed — not attended. */
  totalIncomplete?: number;
  attendances: AttendanceRecord[];
  absentStudents: (Pick<User, 'id' | 'firstName' | 'lastName' | 'studentId'> & { lastFailedAvgRssi?: number | null })[];
}

/** A logged weak-signal or rejected check-in attempt — see server CheckInGateAttempt. */
export interface GateAttempt {
  id: string;
  userId: string;
  user: Pick<User, 'id' | 'firstName' | 'lastName' | 'studentId'>;
  classId: string | null;
  channel: 'BLE' | 'QR' | 'ONLINE' | 'CHECKOUT';
  reason: string;
  avgRssi?: number | null;
  sampleCount?: number | null;
  dwellSeconds?: number | null;
  createdAt: string;
}

export interface ClassPingResponse {
  id: string;
  pingId: string;
  userId: string;
  rssi: number | null;
  respondedAt: string;
}

export interface ClassPing {
  id: string;
  classId: string;
  initiatedById: string;
  createdAt: string;
  expiresAt: string;
  responses?: ClassPingResponse[];
  /** 09-29: the (up to 5) students this spot check went to, and whether each confirmed. Staff only. */
  targets?: { userId: string; firstName: string; lastName: string; studentId: string | null; responded: boolean; respondedAt: string | null }[];
  expired?: boolean;
}

export interface Broadcast {
  id: string;
  title: string;
  body: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  createdByName: string;
  school: { id: string; name: string } | null;
  course: { id: string; name: string; code: string } | null;
  major: { id: string; name: string; code: string } | null;
  /** Executive Ed Phase 7 — cohort-scoped targeting, alongside course/major. */
  cohort: { id: string; name: string; year: number } | null;
  /** UAT F17 — department-wide. */
  orgUnit?: { id: string; name: string } | null;
  /** Delivery channels this broadcast fanned out to — defaults to ['IN_APP'] server-side. */
  channels?: ('IN_APP' | 'EMAIL')[];
  resourceUrl: string | null;
  resourceLabel: string | null;
  createdAt: string;
  /** SBS Phase 8 — when it went live (older rows: createdAt), optional expiry, and last edit. */
  publishedAt?: string;
  expiresAt?: string | null;
  editedAt?: string | null;
  isRead: boolean;
}

/** SBS Phase 8 — an announcement as its authors/admins manage it (GET /broadcasts/manage). */
export type BroadcastStatus = 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'WITHDRAWN';
export type BroadcastManageTab = 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'ENDED';
export interface ManagedBroadcast {
  id: string;
  /** F1: MANUAL, or TALI_COMPOSER when "Write with TALI" drafted it. */
  source?: string;
  title: string;
  body: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  status: BroadcastStatus;
  expired: boolean;
  createdByName: string;
  school: { id: string; name: string } | null;
  course: { id: string; name: string; code: string } | null;
  major: { id: string; name: string; code: string } | null;
  cohort: { id: string; name: string; year: number } | null;
  /** UAT F17 — a department-wide announcement (HOD / Dean / DVC / School Admin). */
  orgUnit?: { id: string; name: string } | null;
  channels: ('IN_APP' | 'EMAIL')[];
  sendPush: boolean;
  resourceUrl: string | null;
  resourceLabel: string | null;
  createdAt: string;
  updatedAt: string;
  scheduledFor: string | null;
  publishedAt: string | null;
  expiresAt: string | null;
  withdrawnAt: string | null;
  editedAt: string | null;
  audienceFrozen: boolean;
  recipientCount: number;
  readCount: number;
  deliveryStatus: 'SNAPSHOT' | 'PENDING' | 'DELIVERING' | 'DELIVERED' | 'DELIVERED_WITH_FAILURES' | null;
  /** Device-notification outcomes by status (SENT, FAILED, NO_DEVICE, ...) — counts only. */
  push: Record<string, number> | null;
  /** SBS Phase 9 — email outcomes by delivery status (QUEUED, SENT, DELIVERED, SUPPRESSED, ...). */
  email?: Record<string, number> | null;
}
export interface ManagedBroadcastDetail {
  announcement: ManagedBroadcast | null;
  history: { action: string; at: string; by: string | null; detail: Record<string, unknown> }[];
}

/** "Request Feedback" — a cohort-wide ad hoc survey, distinct from Broadcast (announcement, no
 * response expected) and from the attendance-scoped NPS engine. See server/src/services/
 * feedbackRequest.service.ts. */
export type FeedbackQuestionType = 'SCALE' | 'CHOICE' | 'TEXT';

/** SBS Phase 5 — one campaign/session question (frozen once a campaign is sent). */
export interface FeedbackQuestion {
  id: string;
  type: FeedbackQuestionType;
  prompt: string;
  options?: string[];
  required: boolean;
}

export type CampaignStatus = 'OPEN' | 'CLOSED';

export interface FeedbackRequest {
  id: string;
  title: string;
  prompt: string;
  createdByName: string;
  /** First targeted programme; null for a whole-school campaign. Prefer `audienceLabel`. */
  cohort: { id: string; name: string; year: number } | null;
  /** COHORT = one or more programmes (`cohorts`); SCHOOL = every student at the school. */
  audience?: 'COHORT' | 'SCHOOL';
  /** "AMP 2026, SMLP 2026" or "All students at …" — what to show for the audience. */
  audienceLabel?: string;
  cohorts?: { id: string; name: string; year: number }[];
  /** False when the caller can see it (it reached their programme) but didn't send it. */
  canManage?: boolean;
  /** CAMPAIGN = sent by a person; COURSE_END = the automatic end-of-course questionnaire. */
  kind?: 'CAMPAIGN' | 'COURSE_END';
  school: { id: string; name: string };
  createdAt: string;
  closesAt: string | null;
  closedAt: string | null;
  status: CampaignStatus;
  questionCount: number;
  /** Frozen at send — never recomputed from current enrolment. */
  recipientCount: number;
  responseCount: number;
  /** Percentage, or null when there were no recipients. */
  responseRate: number | null;
}

/** Per-question anonymous aggregate; every score/distribution/comment is null when suppressed. */
export interface FeedbackQuestionResult {
  id: string;
  type: FeedbackQuestionType;
  prompt: string;
  answered: number;
  average?: number | null;
  distribution?: number[] | null;
  options?: string[];
  comments?: string[] | null;
}

/** GET /feedback-requests/:id/results — anonymous to all staff (no respondent identity at all). */
/** GET /feedback-requests/audiences — what the Request Feedback form may offer this account. */
export interface CampaignAudiences {
  canSend: boolean;
  /** Why the form is unavailable, in words (null when canSend). */
  reason: string | null;
  school: { id: string; name: string } | null;
  canSurveySchool: boolean;
  canAskOneStudent: boolean;
  cohorts: { id: string; name: string; year: number }[];
}

export interface FeedbackRequestResults {
  id: string;
  title: string;
  prompt: string;
  cohort: { id: string; name: string; year: number };
  createdAt: string;
  closesAt: string | null;
  closedAt: string | null;
  status: CampaignStatus;
  privacy: 'ANONYMOUS_TO_STAFF';
  recipientCount: number;
  responseCount: number;
  responseRate: number | null;
  /** True below the minimum group size: counts only, no scores or comments. */
  suppressed: boolean;
  avgScore: number | null;
  questions: FeedbackQuestionResult[];
}

export interface FeedbackSignal { average: number | null; answered: number }

export interface FeedbackPeriodSummary {
  from: string;
  to: string;
  eligible: number;
  responses: number;
  responseRate: number | null;
  overall: FeedbackSignal;
  facilitator: FeedbackSignal;
  relevance: FeedbackSignal;
}

/** GET /feedback/intelligence — session feedback, anonymous and role-scoped. */
export interface FeedbackIntelligence {
  minResponses: number;
  current: FeedbackPeriodSummary | null;
  previous: FeedbackPeriodSummary | null;
  trend: { weekStart: string; responses: number; overall: number | null }[];
  courses: {
    courseId: string;
    name: string;
    code: string;
    facilitatorName: string | null;
    responses: number;
    eligible: number;
    responseRate: number | null;
    withheld: boolean;
    overall: number | null;
    facilitator: number | null;
    relevance: number | null;
  }[];
  comments: { total: number; withheld: boolean; items: string[] };
  /** 09-27 — the school's own 1–5 session questions; average withheld below minResponses. */
  customQuestions?: { id: string; prompt: string; responses: number; withheld: boolean; average: number | null; max: number }[];
}

/** GET /feedback/question-sets — a school's own questions (Executive Education). */
export interface SchoolQuestion { id?: string; prompt: string }
export interface FeedbackQuestionSets { session: SchoolQuestion[]; courseEnd: SchoolQuestion[]; updatedAt: string | null }

/** One row from GET /attendance/course-records (CSV export). */
export interface CourseAttendanceExportRow {
  classTitle: string;
  classDate: string;
  room?: string | null;
  studentId?: string | null;
  firstName: string;
  lastName: string;
  checkInAt: string;
  checkOutAt: string | null;
  checkInType: CheckInType | string;
  punctuality: string;
  checkOutState?: CheckOutState | null;
  outcome?: AttendanceOutcome | null;
}

export interface ClassAttendanceStat {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  room?: string;
  course: {
    id: string;
    name: string;
    code: string;
    lecturer: Pick<User, 'id' | 'firstName' | 'lastName'>;
  };
  /** SBS Phase 6: for a delivered session, the delegates expected at it; otherwise current enrolment. */
  totalEnrolled: number;
  /** Complete attendance only (an incomplete check-in is in totalIncomplete). */
  totalCheckedIn: number;
  totalIncomplete?: number;
  /** Check-in window closed — only delivered sessions count toward rates. */
  delivered?: boolean;
  attendanceRate: number;
  /** P14 (D-12A.6) — Complete % beside checked-in % (null = not scored / institution OFF). */
  checkoutMode?: 'OFF' | 'SHADOW' | 'ENFORCED';
  completeRate?: number | null;
  checkoutClassFlags?: string[];
  checkInBreakdown: {
    BLE: number;
    QR: number;
    MANUAL: number;
  };
}

/** GET /attendance/campus-analytics — admin matte analytics bento bundle */
/** Row from GET /feedback/analytics/participation-by-gender (Executive Ed Phase 9) — one row per
 * course x gender, already aggregated server-side (v_module_participation_by_gender view), so no
 * demographic masking needed on this shape. Raw snake_case column names, matching the SQL view. */
export interface NpsParticipationByGenderRow {
  course_id: string;
  course_name: string;
  course_code: string;
  gender: string | null;
  enrolled_count: number;
  class_count: number;
  possible_checkins: number;
  present_checkins: number;
  participation_rate_pct: number;
}

/** Row from GET /feedback/analytics/nps-by-lecturer (Executive Ed Phase 9) — one row per class
 * session with its average NPS score (v_module_nps_by_lecturer view). */
export interface NpsByLecturerRow {
  course_id: string;
  course_name: string;
  course_code: string;
  lecturer_id: string;
  lecturer_name: string;
  class_id: string;
  class_title: string;
  class_date: string;
  avg_nps: number | null;
  response_count: number;
}

export interface CampusAnalytics {
  fetchedAtIso: string;
  scopedSchoolId: string | null;
  attendanceThreshold: number;
  overallAttendancePct: number;
  overallTrendSparkline: { label: string; date: string; value: number }[];
  attendanceDecayByWeek: {
    weekLabel: string;
    pct: number;
    volumePresent: number;
    volumeEligible: number;
  }[];
  blockedGateAttemptsBle: number;
  blockedGateAttemptsQr: number;
  atRiskStudentCount: number;
  atRiskStudents: { id: string; studentId: string; displayName: string; attendancePct: number }[];
  trafficHeatmapCells: { dayIdx: number; hour: number; intensity: number; dayLabel: string }[];
  trafficHeatmapMax: number;
  hourRange: { start: number; end: number };
  roomUtilization: {
    room: string;
    enrolledTotal: number;
    checkedInTotal: number;
    utilizationPct: number;
  }[];
  unloggedSessions: {
    id: string;
    title: string;
    courseCode: string;
    lecturerName: string;
    dateIso: string;
    enrolled: number;
  }[];
  sessionCount: number;
}

export interface DashboardStats {
  totalStudents: number;
  totalLecturers: number;
  totalCourses: number;
  totalClasses: number;
  todayAttendances: number;
  pendingApprovals: number;
  recentAttendances: AttendanceRecord[];
  attendanceByDay: { date: string; count: number }[];
  attendanceThreshold: number;
  biometricFlagsCount: number;
}

export interface ExecutiveSummary {
  activeTermName: string | null;
  campusAttendanceRate: number;
  totalBiometricFlags: number;
  hardwareHealthPct: number;
  beaconsOnline: number;
  beaconsTotal: number;
  lowestPerformingFaculty: { name: string; attendanceRate: number } | null;
}

export interface Conversation {
  id: string;
  otherUser: Pick<User, 'id' | 'firstName' | 'lastName' | 'role' | 'avatarUrl'>;
  lastMessage?: Message;
  unreadCount: number;
  updatedAt: string;
  isMuted: boolean;
}

export interface MessageReplyPreview {
  id: string;
  content: string;
  senderName: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  sender?: Pick<User, 'id' | 'firstName' | 'lastName'>;
  content: string;
  read: boolean;
  createdAt: string;
  replyTo?: MessageReplyPreview | null;
}

export interface AnalyticsStat {
  courseId: string;
  courseName: string;
  total: number;
  attended: number;
  percentage: number;
}

export interface RoomTargets {
  schoolId: string | null;
  courses: { id: string; name: string; code: string }[];
}

export interface RoomMessage {
  id: string;
  conversationId: string;
  senderId: string | null;
  sender: Pick<User, 'id' | 'firstName' | 'lastName'> | null;
  content: string;
  isAnonymous: boolean | null;
  isMine: boolean;
  createdAt: string;
  replyTo?: MessageReplyPreview | null;
}

export interface RoomMessagesResponse {
  messages: RoomMessage[];
  isAnonymousEnabled: boolean;
  conversationId: string;
  isMuted: boolean;
}

export interface ContactGroup {
  courseId: string;
  courseName: string;
  courseCode: string;
  contacts: (Pick<User, 'id' | 'firstName' | 'lastName' | 'role' | 'avatarUrl'> & { email?: string })[];
}

export interface ConversationRoomInfo {
  id: string;
  title?: string; // Class room (legacy)
  name?: string;  // School room, or Course room
  code?: string;  // Course room
  course?: { name: string; code: string }; // Class room's parent course
}

export interface AdminConversation {
  id: string;
  kind: 'DIRECT' | 'CLASS' | 'COURSE' | 'SCHOOL';
  user1: (Pick<User, 'id' | 'firstName' | 'lastName' | 'role' | 'avatarUrl'> & { email?: string }) | null;
  user2: (Pick<User, 'id' | 'firstName' | 'lastName' | 'role' | 'avatarUrl'> & { email?: string }) | null;
  room: ConversationRoomInfo | null;
  lastMessage?: Message;
  messageCount: number;
  hasPendingFlags: boolean;
  pendingFlagCount: number;
  /** COURSE/SCHOOL rooms only — resolved effective value (null for DIRECT/CLASS). */
  isAnonymousEnabled: boolean | null;
  updatedAt: string;
  createdAt: string;
}

export interface AdminConversationDetail {
  conversation: {
    id: string;
    kind: 'DIRECT' | 'CLASS' | 'COURSE' | 'SCHOOL';
    user1: Pick<User, 'id' | 'firstName' | 'lastName' | 'role' | 'avatarUrl'> | null;
    user2: Pick<User, 'id' | 'firstName' | 'lastName' | 'role' | 'avatarUrl'> | null;
    room: ConversationRoomInfo | null;
  };
  messages: (Message & {
    sender?: Pick<User, 'id' | 'firstName' | 'lastName' | 'role'>;
    isAnonymous?: boolean;
    flags?: MessageFlag[];
  })[];
}

export interface MessageFlag {
  id: string;
  conversationId: string;
  messageId?: string;
  message?: Pick<Message, 'id' | 'content' | 'createdAt' | 'senderId'>;
  flaggedById: string;
  flaggedBy?: Pick<User, 'id' | 'firstName' | 'lastName' | 'role'>;
  reason: string;
  status: string;
  resolvedById?: string;
  resolvedBy?: Pick<User, 'id' | 'firstName' | 'lastName'>;
  resolvedNote?: string;
  conversation?: {
    id: string;
    kind?: 'DIRECT' | 'CLASS' | 'COURSE' | 'SCHOOL';
    user1: Pick<User, 'id' | 'firstName' | 'lastName' | 'role' | 'avatarUrl'> | null;
    user2: Pick<User, 'id' | 'firstName' | 'lastName' | 'role' | 'avatarUrl'> | null;
    room?: ConversationRoomInfo | null;
  };
  createdAt: string;
  updatedAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  type: 'MESSAGE' | 'ATTENDANCE' | 'FLAG' | 'SYSTEM' | 'TICKET' | 'FACILITY_TICKET' | 'FACILITY_TICKET_ACKNOWLEDGED';
  title: string;
  body: string;
  read: boolean;
  metadata?: string;
  createdAt: string;
}

export interface TicketMessage {
  id: string;
  ticketId: string;
  senderId: string;
  sender?: Pick<User, 'id' | 'firstName' | 'lastName' | 'role'>;
  content: string;
  createdAt: string;
}

export interface Ticket {
  id: string;
  schoolId: string;
  school?: Pick<School, 'id' | 'name' | 'code' | 'color'>;
  createdById: string | null;
  createdBy?: Pick<User, 'id' | 'firstName' | 'lastName' | 'email'> | null;
  subject: string;
  /** P12 — GENERAL, or BEACON_HEALTH (system-raised; body carries the facts). */
  category?: string;
  body?: string | null;
  escalatedToPlatformAt?: string | null;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  assignedToId?: string | null;
  assignedTo?: Pick<User, 'id' | 'firstName' | 'lastName' | 'email'> | null;
  messages?: TicketMessage[];
  _count?: { messages: number };
  createdAt: string;
  updatedAt: string;
  /** UAT F7 — when the platform acknowledged / resolved it, how, and the record (audit rows). */
  acknowledgedAt?: string | null;
  resolvedAt?: string | null;
  resolutionNote?: string | null;
  timeline?: { action: string; at: string; actor: { id: string; firstName: string; lastName: string } | null; before: unknown; after: unknown; reason: string | null }[];
}

/** SBS Comms & Concierge plan, Phase 3 — Facilities Escalation Engine. Deliberately its own type,
 * not reusing `Ticket` — a distinct model server-side (`FacilityTicket`), different lifecycle
 * (acknowledge/resolve vs the platform-support ticket's IN_PROGRESS/CLOSED), and its own SLA
 * timer (`slaBreachedAt`). */
export type FacilityTicketPreset = 'AC_TOO_COLD' | 'AV_ISSUE' | 'CATERING' | 'WIFI_INTERNET' | 'SAFETY_MEDICAL' | 'OTHER';

export interface FacilityTicketMessage {
  id: string;
  content: string;
  createdAt: string;
  sender: Pick<User, 'id' | 'firstName' | 'lastName'> & { role?: Role };
}

export interface FacilityTicket {
  id: string;
  schoolId: string;
  school?: Pick<School, 'id' | 'name' | 'code' | 'color'>;
  classId?: string | null;
  class?: { id: string; title: string; room?: string | null } | null;
  createdById: string;
  createdBy?: Pick<User, 'id' | 'firstName' | 'lastName'>;
  presetType: FacilityTicketPreset;
  detail?: string | null;
  /** UAT F21 — EXPIRED: still open at midnight, closed as not handled (kept in the history). */
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED' | 'EXPIRED';
  priority: 'NORMAL' | 'URGENT';
  assignedToId?: string | null;
  assignedTo?: Pick<User, 'id' | 'firstName' | 'lastName'> | null;
  acknowledgedAt?: string | null;
  resolvedAt?: string | null;
  slaBreachedAt?: string | null;
  messages?: FacilityTicketMessage[];
  _count?: { messages: number };
  expiredAt?: string | null;
  /** UAT F21 — the ticket's record, staff only (detail endpoint). */
  timeline?: { action: string; at: string; actor: { id: string; firstName: string; lastName: string } | null; actorRole: string; level: string | null; to: { id: string; firstName: string; lastName: string } | null; reason: string | null }[];
  createdAt: string;
  updatedAt: string;
}

export interface Escalation {
  id: string;
  studentId: string;
  student?: Pick<User, 'id' | 'firstName' | 'lastName' | 'studentId'> & { biometricLockInvalidatedAt?: string | null };
  classId: string;
  class?: {
    id: string;
    title: string;
    startTime: string;
    endTime: string;
    course: { id: string; name: string; code: string; lecturerId: string };
  };
  schoolId: string;
  reason: string;
  status: 'OPEN' | 'RESOLVED';
  resolvedById?: string | null;
  resolvedBy?: Pick<User, 'id' | 'firstName' | 'lastName'> | null;
  resolvedAt?: string | null;
  createdAt: string;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export type IntegrationProvider = 'CANVAS' | 'MOODLE' | 'SALESFORCE' | 'ONEROSTER' | 'BLACKBOARD' | 'BUSINESS_CENTRAL';

export interface IntegrationSyncSummary {
  coursesMatched?: number;
  coursesUnmatched?: { externalId: string; name: string; code: string }[];
  enrollmentsCreated?: number;
  usersUnmatched?: string[];
  recordsConsidered?: number;
  pushed?: number;
  errors?: string[];
}

export interface IntegrationConnection {
  id: string;
  schoolId: string;
  provider: IntegrationProvider;
  /** P7 — rows waiting in Review sync (Integrations badge). */
  pendingReview?: number;
  config: Record<string, unknown>;
  isActive: boolean;
  lastSyncedAt: string | null;
  lastSyncStatus: 'SUCCESS' | 'PARTIAL' | 'FAILED' | null;
  lastSyncError: string | null;
  lastSyncSummary: IntegrationSyncSummary | null;
  createdAt: string;
  updatedAt: string;
}

// ─── SBS Phase 6 — Reports & Executive Intelligence ─────────────────────────────────────────

/** Shared attendance counts (server reportMetrics.service.ts) — rates always travel with them. */
export interface ReportAttendance {
  sessions: number;
  expected: number;
  /** Every check-in (complete or not). */
  present: number;
  /** Complete attendance — the rate's numerator. */
  attended: number;
  /** Checked in, never checked out, window closed — not attended. */
  incomplete: number;
  rejected: number;
  onTime: number;
  late: number;
  extremelyLate: number;
  manual: number;
  checkedOut: number;
  missingCheckOut: number;
  checkOutOpen: number;
  attendanceRate: number | null;
  onTimeRate: number | null;
  checkOutRate: number | null;
}

export interface ReportPeriodOut { from: string; to: string; days: number }

export interface ReportFeedback {
  current: FeedbackPeriodSummary | null;
  previous: FeedbackPeriodSummary | null;
  trend: { weekStart: string; responses: number; overall: number | null }[];
  comments: { total: number; withheld: boolean; items: string[] };
  minResponses: number;
}

export interface ReportCampaigns { campaigns: number; recipients: number; responses: number; responseRate: number | null }

export interface ReportTrendWeek { weekStart: string; sessions: number; expected: number; present: number; attended?: number; incomplete?: number; attendanceRate: number | null }

/** One incomplete attendance on Executive Reports — name + student number only. */
export interface MissingCheckOutRow {
  attendanceId: string;
  name: string;
  studentId: string | null;
  classId: string;
  sessionTitle: string;
  date: string;
  courseName: string;
  courseCode: string;
  checkInAt: string;
  checkInType: string;
}
export interface MissingCheckOuts { total: number; rows: MissingCheckOutRow[] }

export interface ReportSessionRow extends ReportAttendance {
  classId: string;
  title: string;
  date: string;
  courseId: string;
  courseName: string;
  courseCode: string;
  facilitatorName: string | null;
}

export interface ReportProgrammeRow extends ReportAttendance { cohortId: string; name: string; year: number; courseCount: number }

export interface OverviewReport {
  period: ReportPeriodOut;
  previousPeriod: ReportPeriodOut;
  attendanceThreshold: number;
  attendance: ReportAttendance;
  previousAttendance: ReportAttendance;
  feedback: ReportFeedback;
  campaigns: ReportCampaigns;
  trend: ReportTrendWeek[];
  missingCheckOuts?: MissingCheckOuts;
  programmes: ReportProgrammeRow[];
  attention: {
    threshold: number;
    sessionsBelowThreshold: ReportSessionRow[];
    sessionsBelowThresholdCount: number;
    programmesBelowThreshold: ReportProgrammeRow[];
  };
}

export interface ProgrammeReport {
  period: ReportPeriodOut;
  programme: { cohortId: string; name: string; year: number };
  attendanceThreshold: number;
  attendance: ReportAttendance;
  feedback: ReportFeedback;
  campaigns: ReportCampaigns;
  trend: ReportTrendWeek[];
  courses: (ReportAttendance & { courseId: string; name: string; code: string; facilitatorName: string | null })[];
  sessions: ReportSessionRow[];
  missingCheckOuts?: MissingCheckOuts;
}

/** GET /reports/courses/:courseId — one course across its delivered sessions (lecturer course report). */
export interface CourseReportStudent {
  userId: string;
  name: string;
  studentId: string | null;
  /** Delivered sessions they were expected at (enrolled by the end, or checked in). */
  expected: number;
  attended: number;
  incomplete: number;
  late: number;
  attendanceRate: number | null;
  belowThreshold: boolean;
}
export interface CourseReport {
  course: { courseId: string; name: string; code: string; facilitatorName: string | null };
  period: ReportPeriodOut | null;
  attendanceThreshold: number;
  attendance: ReportAttendance;
  sessions: ReportSessionRow[];
  students: CourseReportStudent[];
}

export interface SessionReport {
  session: {
    classId: string; title: string; date: string; startTime: string; endTime: string; room: string | null;
    courseId: string; courseName: string; courseCode: string; facilitatorName: string | null;
  };
  delivered: boolean;
  attendanceThreshold: number;
  attendance: ReportAttendance;
  feedback: {
    opened: boolean; eligible: number; responses: number; responseRate: number | null; withheld: boolean;
    overall: number | null; facilitator: number | null; relevance: number | null; comments: string[];
  };
}

// ─── SBS Phase 7 — Moodle integration centre ────────────────────────────────────────────────

export type MoodleConnectionState = 'NOT_CONFIGURED' | 'NEVER_SYNCED' | 'SYNCING' | 'CONNECTED' | 'COMPLETED_WITH_ISSUES' | 'AUTH_FAILED' | 'UNAVAILABLE' | 'FAILED';

export interface MoodleSyncIssue {
  type: string;
  message: string;
  moodleCourseId?: number;
  moodleUserId?: number;
  moodleSessionId?: number;
  courseCode?: string;
  name?: string;
  email?: string | null;
  classId?: string;
  classTitle?: string;
  date?: string;
}

export interface MoodleSyncRun {
  id: string;
  kind: 'ROSTER' | 'ATTENDANCE_EXPORT';
  trigger: 'MANUAL' | 'SCHEDULED';
  status: 'RUNNING' | 'COMPLETED' | 'COMPLETED_WITH_ISSUES' | 'FAILED';
  startedAt: string;
  finishedAt: string | null;
  counts: Record<string, number>;
  errorCode: string | null;
  errorMessage: string | null;
  initiatedBy: string | null;
}

export interface MoodleOverview {
  connectionId: string;
  schoolId: string;
  isActive: boolean;
  baseUrl: string;
  state: MoodleConnectionState;
  attendanceWriteBack: boolean;
  /** SBS (11-06) — assignments and resources come in as materials. */
  materialsSync: boolean;
  attendanceActivities: { courseId: string; code: string; name: string; moodleCourseId: number; attendanceId: number | null }[];
  totals: { mappedCourses: number; linkedDelegates: number; enrolmentsInMappedCourses: number; attendanceMarksWritten: number; materialsFromElearning?: number };
  running: MoodleSyncRun | null;
  roster: { lastAttempted: MoodleSyncRun | null; lastSuccessful: MoodleSyncRun | null; review: { runId: string; finishedAt: string | null; issues: MoodleSyncIssue[]; total: number } | null };
  attendance: { lastAttempted: MoodleSyncRun | null; lastSuccessful: MoodleSyncRun | null; review: { runId: string; finishedAt: string | null; issues: MoodleSyncIssue[]; total: number } | null };
  history: MoodleSyncRun[];
}

/** UAT F17 — what the Announcements page may offer the signed-in person (GET /broadcasts/audiences). */
export interface ComposeAudiences {
  canCompose: boolean;
  platform: boolean;
  wholeSchool: boolean;
  courses: { id: string; name: string; code: string }[];
  majors: { id: string; name: string }[];
  cohorts: { id: string; name: string; year: number }[];
  orgUnits: { id: string; name: string }[];
}

/** GET /reports/follow-ups — Insights → Follow-ups (owner 09-28): who to reach out to. */
export type FollowUpReason = 'MISSED' | 'NO_CHECK_OUT';
export interface FollowUpDelegate {
  userId: string;
  name: string;
  firstName: string;
  email: string;
  studentId: string | null;
  missed: number;
  noCheckOut: number;
  /** PATTERN_THRESHOLD or more MISSED sessions of one programme. */
  pattern: boolean;
  programmes: { id: string; name: string; missed: number; noCheckOut: number }[];
  sessions: { classId: string; courseName: string; title: string; date: string; startTime: string; reason: FollowUpReason; programmeId: string }[];
}
export interface FollowUpsReport {
  period: { from: string; to: string };
  threshold: number;
  totals: { delegates: number; missed: number; noCheckOut: number; patterns: number };
  delegates: FollowUpDelegate[];
}
