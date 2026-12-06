import type { AttendanceMode, SchoolFeatures } from '../../types';
import type { LearningCheckSettings } from '../../lib/learningChecks';

/** Every on/off switch a tenant has (the settings JSON that rides along in `features` is separate). */
export type FeatureSwitches = Required<Omit<SchoolFeatures, 'learningCheckSettings'>>;
export type TenantFeatures = FeatureSwitches & { learningCheckSettings?: Partial<LearningCheckSettings> };

/** A tenant's settings as the platform edits them (UAT §2) — shared by the tenant page and the wizard. */
export const defaultFeatures: FeatureSwitches = {
  anonymousChat: true,
  biometricStrictMode: false,
  broadcasts: true,
  faceIdCheckIn: true,
  dwellTimeTracking: true,
  messaging: true,
  execEdSuite: false,
  onboardingJourney: false,
  profileCompletionPrompt: true,
  insights: false,
  cohortMoves: false,
  classChanges: false,
  visitors: false,
  learningChecks: false,
  visitorEvents: false,
  leadershipDigest: false,
  tcheck: true,
};

export interface SchoolSettingsValue {
  allowManualLecturerOverride: boolean;
  features: TenantFeatures;
  lateThresholdMinutes: number;
  extremelyLateThresholdMinutes: number;
  attendanceMode: AttendanceMode;
  // Empty string means unset (sent to the API as null). Set only for schools on isolated,
  // separately-provisioned backend infrastructure — e.g. a pilot with its own Railway project.
  apiBaseUrl: string;
}

export const defaultSettings: SchoolSettingsValue = {
  allowManualLecturerOverride: true,
  features: defaultFeatures,
  lateThresholdMinutes: 10,
  extremelyLateThresholdMinutes: 20,
  attendanceMode: 'CALENDAR_BASED',
  apiBaseUrl: '',
};

/** How many switches are on, out of how many (the settings JSON is not a switch). */
export function countSwitches(f: TenantFeatures): { on: number; total: number } {
  const values = Object.entries(f).filter(([k, v]) => k !== 'learningCheckSettings' && typeof v === 'boolean');
  return { on: values.filter(([, v]) => v === true).length, total: values.length };
}
