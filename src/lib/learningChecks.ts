import { api } from './api';
import { API_BASE } from './apiBase';
import type { School, SchoolFeatures } from '../types';

/**
 * Learning checks (build spec 15 Nov 2026) — the dashboard's types and API client.
 * Everything here is behind one per-school switch: `School.features.learningChecks`, which only
 * counts while TALI (`features.insights`) is on too. The server answers 404 on every route when
 * it's off, and the dashboard shows nothing.
 *
 * Words: "Learning checks" for lecturers and students, "Learning evidence" for leaders. Never
 * "engagement", "assistant" or "score". Results are Right / Partly / Missed, never a number.
 */

// ── the switch ─────────────────────────────────────────────────────────────────────────────

/** The one gate: the school's switch, and TALI on as well. */
export function learningChecksOn(features: SchoolFeatures | null | undefined): boolean {
  return !!features?.learningChecks && !!features?.insights;
}
export const schoolHasLearningChecks = (school: Pick<School, 'features'> | null | undefined) => learningChecksOn(school?.features);

/** The footer every learning report carries, on screen, in PDF and in CSV. */
export const LEARNING_FOOTER = 'Shows what students understood. Not a measure of teaching. Not for staff appraisal.';

// ── school settings (School.features.learningCheckSettings) ───────────────────────────────

export interface LearningPause { from: string; to: string; label: string }
export interface LearningCheckSettings {
  checkWindowDays: [number, number];
  autoSendAfterHours: number;
  approvalsBeforeAutoSend: number;
  maxChecksPerStudentPerWeek: number;
  typedShare: number;
  reflectionAtCheckout: boolean;
  welfareContact: { name: string; email: string; phone: string };
  pauses: LearningPause[];
  leaderReleaseHours: number;
  minGroup: number;
  checkInLine: boolean;
}

export const DEFAULT_LEARNING_SETTINGS: LearningCheckSettings = {
  checkWindowDays: [2, 4],
  autoSendAfterHours: 12,
  approvalsBeforeAutoSend: 20,
  maxChecksPerStudentPerWeek: 3,
  typedShare: 0.33,
  reflectionAtCheckout: true,
  welfareContact: { name: '', email: '', phone: '' },
  pauses: [],
  leaderReleaseHours: 48,
  minGroup: 10,
  checkInLine: true,
};

/** Fills gaps from the defaults, so a partial or older JSON never breaks a form. */
export function withLearningDefaults(s: Partial<LearningCheckSettings> | null | undefined): LearningCheckSettings {
  const v = s ?? {};
  const win = Array.isArray(v.checkWindowDays) && v.checkWindowDays.length === 2 ? v.checkWindowDays : DEFAULT_LEARNING_SETTINGS.checkWindowDays;
  return {
    ...DEFAULT_LEARNING_SETTINGS,
    ...v,
    checkWindowDays: [Number(win[0]), Number(win[1])],
    welfareContact: { ...DEFAULT_LEARNING_SETTINGS.welfareContact, ...(v.welfareContact ?? {}) },
    pauses: Array.isArray(v.pauses) ? v.pauses : [],
  };
}


/** Problems a person must fix before saving (plain words; empty = fine). Mirrors the server's LearningSettingsBody. */
export function validateLearningSettings(s: LearningCheckSettings): string[] {
  const out: string[] = [];
  const [a, b] = s.checkWindowDays;
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b > 21 || !(b > a)) out.push('The check must open at least a day after class and close later (e.g. open on day 2, close on day 4).');
  const whole: [keyof LearningCheckSettings, string][] = [['autoSendAfterHours', 'Send-anyway hours'], ['approvalsBeforeAutoSend', 'Sets approved by hand'], ['maxChecksPerStudentPerWeek', 'Checks per week'], ['leaderReleaseHours', 'Hours before leaders see results'], ['minGroup', 'Smallest group']];
  for (const [k, label] of whole) if (!Number.isInteger(s[k])) out.push(`${label} must be a whole number.`);
  if (!(s.typedShare >= 0 && s.typedShare <= 1)) out.push('The share of typed questions must be between 0% and 100%.');
  if (s.minGroup < 2) out.push('The smallest group shown must be at least 2 students.');
  if (s.welfareContact.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.welfareContact.email)) out.push('The welfare contact email does not look right.');
  s.pauses.forEach((p, i) => { if (!p.from || !p.to || p.to < p.from) out.push(`Pause ${i + 1}: the end date must be on or after the start date.`); });
  return out;
}

// ── questions, keys and recaps (as TALI drafts them; server/src/learning/tali.ts) ─────────

export type TapKind = 'MCQ' | 'TF' | 'ORDER' | 'BLANK';
export interface Option { id: string; text: string }
export interface TapForm { kind: TapKind; prompt: string; options?: Option[] }
export interface TypedForm { prompt: string }
export interface QuestionVariant { id: string; tap?: TapForm; typed?: TypedForm }
export interface Question { id: string; topic: string; slide: number | null; variants: QuestionVariant[]; /** "Apply it": goes out only once the lecturer approves it by hand. */ apply?: boolean; topicId?: string | null }
export interface KeyPoint { id: string; text: string; slide: number | null }
export interface VariantKey {
  correctOptionIds?: string[];
  correctOrder?: string[];
  /** One list of accepted answers per blank. */
  blanks?: string[][];
  keyPoints?: KeyPoint[];
  commonMistakes?: string[];
  optionNotes?: Record<string, string>;
  whyRight?: string;
  modelAnswer?: string;
}
/** Per variant id. */
export type AnswerKey = Record<string, VariantKey>;
export interface RecapBullet { text: string; slide?: number | null }
/** The server stores an array of bullets; older/other shapes are read too. */
export type Recap = RecapBullet[] | { bullets: RecapBullet[] } | string[] | null;

export function recapBullets(r: Recap | undefined): RecapBullet[] {
  if (!r) return [];
  const list = Array.isArray(r) ? r : r.bullets ?? [];
  return list.map((b) => (typeof b === 'string' ? { text: b } : b));
}

export type CheckStatus = 'DRAFTING' | 'AWAITING_APPROVAL' | 'SCHEDULED' | 'OPEN' | 'CLOSED' | 'SKIPPED' | 'FAILED';
export type Result = 'RIGHT' | 'PARTLY' | 'MISSED';
/** 1 (a guess) … 5 (certain). */
export type Confidence = 1 | 2 | 3 | 4 | 5;
export interface Topic { id: string; title: string }

// ── lecturer ──────────────────────────────────────────────────────────────────────────────

/** GET /learning-checks/review → { checks }. */
export interface ReviewCheck {
  checkId: string;
  classId: string;
  courseId: string;
  courseCode: string;
  courseName?: string;
  classTitle?: string;
  classStart?: string;
  status: CheckStatus;
  skipReason?: string | null;
  topicId?: string | null;
  topics?: Topic[];
  questions: Question[];
  answerKey: AnswerKey;
  recap: Recap;
  draftedAt?: string | null;
  autoSendAt: string | null;
  willAutoSend: boolean;
  alwaysWaitForMe?: boolean;
  opensAt?: string | null;
  closesAt?: string | null;
  approvedAt?: string | null;
  lecturerNote?: string | null;
  lastError?: string | null;
  /** The unit is in the impact study and this check has no topic yet: pick one before approving. */
  needsTopic?: boolean;
  /** Where the slides came from: the lecturer's upload or the LMS (Canvas / Moodle). */
  slides?: { source: 'UPLOAD' | 'LMS'; fileName: string | null } | null;
  canRedraft?: boolean;
}
type RawReview = ReviewCheck[] | { checks?: ReviewCheck[] };
export function normaliseReview(raw: RawReview | null | undefined): ReviewCheck[] {
  const list = Array.isArray(raw) ? raw : raw?.checks ?? [];
  return list.map((c) => ({ ...c, checkId: c.checkId ?? (c as unknown as { id: string }).id }));
}

/** One row per question, students who were in class only. "covered" = RIGHT; confidence is the 1–5 average; "confidentWrong" = MISSED at 4–5. */
export interface TopicSummary { topic: string; questionId?: string; apply?: boolean; n?: number; covered: number; partly: number; missed: number; confidence: number | null; confidentWrong: number; typed?: { n: number; right: number }; tap?: { n: number; right: number }; overTime?: number }
export interface GroupSummary { answered: number; coveredPercent: number | null }
/** GET /learning-checks/class/:classId/summary (404 when the class has no check). */
export interface ClassSummary {
  checkId?: string;
  status?: CheckStatus;
  closedAt?: string | null;
  n: { offered: number; answered: number; app: number; web: number };
  topics: TopicSummary[];
  attendedVsAbsent: { attended: GroupSummary; absent: GroupSummary } | null;
  topConfusion: string[];
  reflections: { count: number };
  lecturerNote: string | null;
  /** Typed answers TALI couldn't sort: in the lecturer's "To mark" list. */
  toMark?: number;
  overTime?: number;
  medianSeconds?: number | null;
}

/** GET /learning-checks/:checkId/responses — "Student 3" unless the student shares their name. */
export interface ResponseAnswer { questionId: string; format: 'TAP' | 'TYPED'; answer: string | string[] | null; result: Result | null; confidence: Confidence | null; gradedBy: 'KEY' | 'TALI' | 'FALLBACK' | null; seconds?: number | null; overTime?: boolean }
export interface CheckResponse { responseId: string; attempt: number; channel: 'APP' | 'WEB'; faceVerified: boolean; student: string; answers: ResponseAnswer[]; overrides: { questionId: string; result: Result }[] }
/** A typed answer as the lecturer reviews it, with the result that counts (the latest correction wins). */
export interface TypedAnswer { responseId: string; questionId: string; answer: string; result: Result | null; gradedBy: ResponseAnswer['gradedBy']; overridden: boolean; student: string }
export function typedAnswersOf(responses: CheckResponse[]): TypedAnswer[] {
  return responses.flatMap((r) => r.answers
    .filter((a) => a.format === 'TYPED' && typeof a.answer === 'string' && a.answer.trim() !== '')
    .map((a) => {
      const o = (r.overrides ?? []).filter((x) => x.questionId === a.questionId).at(-1);
      return { responseId: r.responseId, questionId: a.questionId, answer: a.answer as string, result: o ? o.result : a.result, gradedBy: a.gradedBy, overridden: !!o, student: r.student };
    }));
}

export interface SlidesResult { docId: string; slides: number; warnings: string[]; status?: 'WILL_DRAFT' | 'REDRAFTING' | 'TOO_LATE' | 'UNIT_OFF' | 'ALREADY_SENT'; note?: string }

/** A typed answer for the lecturer to mark (TALI couldn't sort it), or one in the blind marking check. */
export interface MarkItem { responseId: string; questionId: string; checkId?: string; courseCode?: string; classTitle?: string; prompt: string; answer: string; modelAnswer: string; keyPoints: string[] }

export const SLIDE_TYPES = ['.pdf', '.pptx', '.docx'];
export const SLIDE_MAX_BYTES = 25 * 1024 * 1024;
/** A plain-words reason a file can't be sent, or null when it can. */
export function slideFileProblem(f: File): string | null {
  const ext = f.name.slice(f.name.lastIndexOf('.')).toLowerCase();
  if (!SLIDE_TYPES.includes(ext)) return 'Slides must be a PDF, PowerPoint (.pptx) or Word (.docx) file.';
  if (f.size > SLIDE_MAX_BYTES) return 'That file is over 25 MB. Save a smaller copy, or paste the slide text instead.';
  return null;
}

// ── admin ─────────────────────────────────────────────────────────────────────────────────

/** GET /learning-checks/units → { units }. */
export interface UnitSetting {
  courseId: string;
  code: string;
  name: string;
  enabled: boolean;
  alwaysWaitForMe: boolean;
  approvalsCount: number;
  impactStudy: boolean;
  studyStartedAt: string | null;
  topics: Topic[];
}

export interface MarksCounts { create: number; update: number; unchanged: number; error: number; total: number }
export interface MarksRow { row: number; student: string; item: string; kind: 'CAT' | 'EXAM' | 'OTHER'; max: number; marks: number | null; status?: 'SAT' | 'ABSENT' | 'EXEMPT'; topic: string | null; date: string | null; action: 'CREATE' | 'UPDATE' | 'UNCHANGED' | 'ERROR'; message?: string }
/** POST /marks/dry-run — nothing written. */
export interface MarksDryRun { format: 'canvas' | 'generic'; counts: MarksCounts; items: string[]; rows: MarksRow[] }
/** POST /marks/apply. */
export interface MarksApplied { importRunId: string; format: 'canvas' | 'generic'; counts: MarksCounts; errors: { row: number; student: string; item: string; message?: string }[] }
/** GET /items?courseId= — the unit's assessment items, to tag each with a topic. */
export interface AssessmentItem { id: string; courseId: string; courseCode: string; name: string; kind: 'CAT' | 'EXAM' | 'OTHER'; maxMarks: number; topicId: string | null; date: string | null; marks: number }

// ── students on the web (no phone) ────────────────────────────────────────────────────────

export interface CheckQuestion { questionId: string; variantId: string; format: 'TAP' | 'TYPED'; tap?: TapForm; typed?: TypedForm; /** The time this question should take. */ seconds?: number; apply?: boolean }
export interface StartedCheck {
  responseId: string;
  attempt: 1 | 2;
  questions: CheckQuestion[];
  /** Question ids already answered in this attempt (a reopened link carries on). */
  answered?: string[];
  /** Older servers sent the recap here; it is only ever shown AFTER the questions. */
  recap?: Recap;
  seconds?: number;
  unsupervisedNote?: string;
  checkId?: string; courseCode?: string; courseName?: string; classTitle?: string; classDate?: string; closesAt?: string | null;
}
export interface PublicLearn { school: { name: string; logo: string | null }; student: { firstName: string }; consentAsked?: boolean; check: StartedCheck }
export interface AnswerResult {
  result: Result | null;
  /** While the check is open, a missed answer gets a hint and where to look; the answer itself comes at `revealAt`. */
  feedback: { why?: string; missing?: string; wrong?: string; modelAnswer?: string; slide?: number | null; hint?: string; revealAt?: string | null };
  /** A student who missed the class: the recap, once every question is answered. */
  recap?: RecapBullet[];
  encouragement?: { id: string; text: string } | null;
  milestone?: { text: string } | null;
  /** Every question in this attempt answered. */
  done?: boolean;
  gradedBy?: 'KEY' | 'TALI' | 'FALLBACK' | null;
  /** Distress: the check stops, the welfare contact shows, nothing is sorted. */
  welfare?: { message: string; contact: { name: string; email: string; phone: string } } | null;
}
export type Answer = string | string[];

// ── the client ────────────────────────────────────────────────────────────────────────────

const enc = encodeURIComponent;
const forSchool = (schoolId?: string) => (schoolId ? `?schoolId=${enc(schoolId)}` : '');

export const learningApi = {
  // admin (settings also for a Super Admin, with the school's id)
  getSettings: (schoolId?: string) => api.get<{ enabled: boolean; settings: Partial<LearningCheckSettings> }>(`/learning-checks/settings${forSchool(schoolId)}`).then((r) => withLearningDefaults(r.settings)),
  putSettings: (s: LearningCheckSettings, schoolId?: string) => api.put(`/learning-checks/settings${forSchool(schoolId)}`, s),
  units: () => api.get<{ units: UnitSetting[] }>('/learning-checks/units').then((r) => r.units ?? []),
  putUnit: (courseId: string, body: { enabled?: boolean; alwaysWaitForMe?: boolean; topics?: Topic[] }) => api.put<UnitSetting | undefined>(`/learning-checks/units/${enc(courseId)}`, body),
  setUnits: (courseIds: string[], enabled: boolean) => api.put<{ units: UnitSetting[] }>('/learning-checks/units', { courseIds, enabled }).then((r) => r.units ?? []),
  marksTemplate: (courseId: string) => api.getText(`/learning-checks/marks/template?courseId=${enc(courseId)}`),
  startStudy: (courseId: string) => api.post(`/learning-checks/study/${enc(courseId)}/start`, {}),
  marksDryRun: (courseId: string, csv: string) => api.post<MarksDryRun>('/learning-checks/marks/dry-run', { courseId, csv }),
  marksApply: (courseId: string, csv: string) => api.post<MarksApplied>('/learning-checks/marks/apply', { courseId, csv }),
  items: (courseId: string) => api.get<{ items: AssessmentItem[] }>(`/learning-checks/items?courseId=${enc(courseId)}`).then((r) => r.items ?? []),
  putItemTopic: (itemId: string, topicId: string | null) => api.put(`/learning-checks/items/${enc(itemId)}`, { topicId }),
  exportCsv: () => api.getText('/learning-checks/export'),

  // lecturer (and School Admin, for any unit)
  review: () => api.get<RawReview>('/learning-checks/review').then(normaliseReview),
  edit: (checkId: string, body: { questions?: Question[]; answerKey?: AnswerKey; recap?: RecapBullet[]; topicId?: string | null }) => api.put(`/learning-checks/${enc(checkId)}`, body),
  approve: (checkId: string) => api.post(`/learning-checks/${enc(checkId)}/approve`, {}),
  redraft: (checkId: string) => api.post(`/learning-checks/${enc(checkId)}/redraft`, {}),
  toMark: () => api.get<{ items: MarkItem[]; total: number }>('/learning-checks/to-mark'),
  markingSample: (courseId: string) => api.get<{ items: MarkItem[]; available: number }>(`/learning-checks/marking-check/${enc(courseId)}`),
  skip: (checkId: string) => api.post(`/learning-checks/${enc(checkId)}/skip`, {}),
  uploadSlides: (classId: string, file: File) => { const f = new FormData(); f.append('classId', classId); f.append('file', file); return api.postForm<SlidesResult>('/learning-checks/slides', f); },
  pasteSlides: (classId: string, text: string) => api.post<SlidesResult>('/learning-checks/slides', { classId, text }),
  summary: (classId: string) => api.get<ClassSummary>(`/learning-checks/class/${enc(classId)}/summary`),
  responses: (checkId: string) => api.get<{ responses: CheckResponse[] }>(`/learning-checks/${enc(checkId)}/responses`).then((r) => r.responses ?? []),
  override: (responseId: string, questionId: string, result: Result, blind = false) => api.post(`/learning-checks/responses/${enc(responseId)}/override`, { questionId, result, ...(blind ? { blind: true } : {}) }),
  note: (checkId: string, note: string) => api.put(`/learning-checks/${enc(checkId)}/note`, { note }),
};

/** The no-phone page: no sign-in, the token in the link is the only credential. */
export const publicLearnApi = {
  async load(webToken: string): Promise<PublicLearn> {
    const r = await fetch(`${API_BASE}/public/learn/${enc(webToken)}`, { cache: 'no-store' });
    if (!r.ok) {
      const e = (await r.json().catch(() => ({}))) as { error?: string };
      // 404: not a valid link; 409: closed, or not open yet.
      throw Object.assign(new Error(e.error || 'unavailable'), { status: r.status });
    }
    return r.json();
  },
  async consent(webToken: string, body: { shareNameWithLecturer: boolean; research: boolean }): Promise<void> {
    const r = await fetch(`${API_BASE}/public/learn/${enc(webToken)}/consent`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
    if (!r.ok) throw Object.assign(new Error('not saved'), { status: r.status });
  },
  async answer(webToken: string, body: { responseId: string; questionId: string; variantId: string; answer: Answer; confidence: Confidence; elapsedMs?: number }): Promise<AnswerResult> {
    const r = await fetch(`${API_BASE}/public/learn/${enc(webToken)}/answer`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store',
    });
    if (!r.ok) {
      const e = (await r.json().catch(() => ({}))) as { error?: string };
      throw Object.assign(new Error(e.error || 'not sent'), { status: r.status });
    }
    return r.json();
  },
};

/** The server's logo path ('/api/logos/…') as a URL on this dashboard's backend. */
export function logoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:/i.test(path)) return path;
  return `${API_BASE.replace(/\/api$/, '')}${path}`;
}

// ── words ─────────────────────────────────────────────────────────────────────────────────

export const RESULT_WORD: Record<Result, string> = { RIGHT: 'Right', PARTLY: 'Partly', MISSED: 'Not yet' };
export const RESULT_EMOJI: Record<Result, string> = { RIGHT: '✅', PARTLY: '🌓', MISSED: '💡' };
/** The "how sure" slider: a number and a face per level (the same five on every platform). */
export const CONFIDENCE: { value: Confidence; emoji: string; label: string }[] = [
  { value: 1, emoji: '🎲', label: 'Guessing' },
  { value: 2, emoji: '🤔', label: 'Not sure' },
  { value: 3, emoji: '🙂', label: 'Fairly sure' },
  { value: 4, emoji: '😊', label: 'Sure' },
  { value: 5, emoji: '💯', label: 'Certain' },
];

/** "1:30" for 90 seconds. */
export const clock = (secs: number) => `${Math.floor(Math.max(0, secs) / 60)}:${String(Math.floor(Math.max(0, secs) % 60)).padStart(2, '0')}`;
/** "about 3 minutes" for a check. */
export const minutesWords = (secs: number) => { const m = Math.max(1, Math.round(secs / 60)); return `about ${m} minute${m === 1 ? '' : 's'}`; };
