import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LEARNING_SETTINGS, learningChecksOn, logoUrl, normaliseReview, recapBullets, slideFileProblem, typedAnswersOf,
  validateLearningSettings, withLearningDefaults, type CheckResponse, type ReviewCheck,
} from './learningChecks';

describe('learningChecksOn', () => {
  it('needs both the switch and TALI', () => {
    expect(learningChecksOn({ learningChecks: true, insights: true })).toBe(true);
    expect(learningChecksOn({ learningChecks: true, insights: false })).toBe(false);
    expect(learningChecksOn({ learningChecks: false, insights: true })).toBe(false);
    expect(learningChecksOn(undefined)).toBe(false);
  });
});

describe('settings', () => {
  it('fills gaps from the defaults', () => {
    const s = withLearningDefaults({ minGroup: 8, welfareContact: { name: 'Dean of Students', email: '', phone: '' } });
    expect(s.minGroup).toBe(8);
    expect(s.checkWindowDays).toEqual([2, 4]);
    expect(s.welfareContact.name).toBe('Dean of Students');
    expect(s.pauses).toEqual([]);
  });

  it('accepts the defaults', () => {
    expect(validateLearningSettings(DEFAULT_LEARNING_SETTINGS)).toEqual([]);
  });

  it('rejects what the server would refuse', () => {
    const bad = { ...DEFAULT_LEARNING_SETTINGS, checkWindowDays: [4, 2] as [number, number], minGroup: 1, typedShare: 2, welfareContact: { name: '', email: 'nope', phone: '' }, pauses: [{ from: '2026-12-10', to: '2026-12-01', label: 'CATs' }] };
    const problems = validateLearningSettings(bad);
    expect(problems.length).toBe(5);
    expect(validateLearningSettings({ ...DEFAULT_LEARNING_SETTINGS, autoSendAfterHours: 1.5 })).toHaveLength(1);
    expect(validateLearningSettings({ ...DEFAULT_LEARNING_SETTINGS, checkWindowDays: [0, 3] })).toHaveLength(1);
  });
});

describe('shapes', () => {
  it('reads recaps as bullets', () => {
    expect(recapBullets([{ text: 'a', slide: 2 }])).toEqual([{ text: 'a', slide: 2 }]);
    expect(recapBullets(['a'])).toEqual([{ text: 'a' }]);
    expect(recapBullets({ bullets: [{ text: 'b' }] })).toEqual([{ text: 'b' }]);
    expect(recapBullets(null)).toEqual([]);
  });

  it('reads the review list as { checks } or an array', () => {
    const c = { checkId: 'c1', classId: 'k1' } as ReviewCheck;
    expect(normaliseReview({ checks: [c] })[0]!.checkId).toBe('c1');
    expect(normaliseReview([{ id: 'c2' } as unknown as ReviewCheck])[0]!.checkId).toBe('c2');
    expect(normaliseReview(null)).toEqual([]);
  });

  it('lists typed answers with the latest correction winning', () => {
    const responses: CheckResponse[] = [{
      responseId: 'r1', attempt: 1, channel: 'WEB', faceVerified: false, student: 'Student 1',
      answers: [
        { questionId: 'q1', format: 'TAP', answer: 'o1', result: 'RIGHT', confidence: 3, gradedBy: 'KEY' },
        { questionId: 'q2', format: 'TYPED', answer: 'Because of redundancy', result: 'MISSED', confidence: 2, gradedBy: 'TALI' },
        { questionId: 'q3', format: 'TYPED', answer: null, result: null, confidence: 1, gradedBy: null },
      ],
      overrides: [{ questionId: 'q2', result: 'PARTLY' }, { questionId: 'q2', result: 'RIGHT' }],
    }];
    const out = typedAnswersOf(responses);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ questionId: 'q2', result: 'RIGHT', overridden: true, student: 'Student 1' });
  });

  it('checks slide files before upload', () => {
    expect(slideFileProblem(new File(['x'], 'week3.pdf'))).toBeNull();
    expect(slideFileProblem(new File(['x'], 'week3.PPTX'))).toBeNull();
    expect(slideFileProblem(new File(['x'], 'week3.key'))).toMatch(/PDF/);
    const big = new File(['x'], 'big.pdf');
    Object.defineProperty(big, 'size', { value: 26 * 1024 * 1024 });
    expect(slideFileProblem(big)).toMatch(/25 MB/);
  });

  it('turns the server logo path into a URL on the backend', () => {
    expect(logoUrl('/api/logos/school/s1')).toBe('/api/logos/school/s1');
    expect(logoUrl(null)).toBeNull();
  });
});
