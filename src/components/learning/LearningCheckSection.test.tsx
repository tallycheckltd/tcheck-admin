import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ClassSummary, ReviewCheck } from '../../lib/learningChecks';

const apiMock = vi.hoisted(() => ({
  review: vi.fn(), summary: vi.fn(), responses: vi.fn(), approve: vi.fn(), skip: vi.fn(), edit: vi.fn(), putUnit: vi.fn(),
  uploadSlides: vi.fn(), pasteSlides: vi.fn(), override: vi.fn(), note: vi.fn(),
}));
vi.mock('../../lib/learningChecks', async (orig) => ({ ...(await orig<typeof import('../../lib/learningChecks')>()), learningApi: apiMock }));

import LearningCheckSection from './LearningCheckSection';

const awaiting: ReviewCheck = {
  checkId: 'c1', classId: 'k1', courseId: 'u1', courseCode: 'BIT 2203', status: 'AWAITING_APPROVAL',
  // Question 1 is always typed (its tap form is never shown); the tap question here is question 2.
  questions: [{ id: 'q0', topic: 'Keys', slide: 3, variants: [{ id: 'q0a', typed: { prompt: 'What is a candidate key?' } }] }, { id: 'q1', topic: 'Normalisation', slide: 7, variants: [{ id: 'q1a', tap: { kind: 'MCQ', prompt: 'Why normalise?', options: [{ id: 'o1', text: 'Remove redundancy' }, { id: 'o2', text: 'Add columns' }] }, typed: { prompt: 'Explain why we normalise.' } }] }],
  answerKey: { q1a: { correctOptionIds: ['o1'], optionNotes: { o2: 'Columns are not the point.' }, modelAnswer: 'To remove redundancy.', keyPoints: [{ id: 'k1', text: 'Redundancy', slide: 7 }] } },
  recap: [{ text: 'Normal forms reduce repetition', slide: 6 }],
  autoSendAt: '2026-11-16T06:00:00.000Z', willAutoSend: true, alwaysWaitForMe: false,
};
const summary: ClassSummary = {
  checkId: 'c1', status: 'CLOSED', n: { offered: 40, answered: 31, app: 25, web: 6 },
  topics: [{ topic: 'Normalisation', covered: 20, partly: 6, missed: 5, confidence: 2.4, confidentWrong: 2 }],
  attendedVsAbsent: { attended: { answered: 28, coveredPercent: 70 }, absent: { answered: 3, coveredPercent: 33 } },
  topConfusion: ['When is a table in 3NF?'], reflections: { count: 12 }, lecturerNote: null,
};

beforeEach(() => {
  Object.values(apiMock).forEach((f) => f.mockReset());
  apiMock.summary.mockRejectedValue(Object.assign(new Error('No learning check for this class'), { status: 404 }));
  apiMock.responses.mockResolvedValue([]);
});

describe('LearningCheckSection (lecturer)', () => {
  it('shows what TALI drafted, with answers and notes, and approves it', async () => {
    apiMock.review.mockResolvedValue([awaiting]);
    apiMock.approve.mockResolvedValue({ status: 'SCHEDULED' });
    render(<LearningCheckSection classId="k1" />);
    expect(await screen.findByText('Why normalise?')).toBeTruthy();
    expect(screen.getByText('Columns are not the point.')).toBeTruthy();
    expect(screen.getByText('To remove redundancy.')).toBeTruthy();
    expect(screen.getByText(/Auto-sends/)).toBeTruthy();
    expect(screen.getByText('Normal forms reduce repetition')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Approve all/ }));
    await waitFor(() => expect(apiMock.approve).toHaveBeenCalledWith('c1'));
  });

  it('edits a question and sends the recap as a list', async () => {
    apiMock.review.mockResolvedValue([awaiting]);
    apiMock.edit.mockResolvedValue({});
    render(<LearningCheckSection classId="k1" />);
    fireEvent.click(await screen.findByRole('button', { name: /Edit/ }));
    fireEvent.change(screen.getByLabelText('Question 2 version A tap question'), { target: { value: 'Why do we normalise tables?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(apiMock.edit).toHaveBeenCalled());
    const [id, body] = apiMock.edit.mock.calls[0]!;
    expect(id).toBe('c1');
    expect(body.questions[1].variants[0].tap.prompt).toBe('Why do we normalise tables?');
    expect(body.recap).toEqual([{ text: 'Normal forms reduce repetition', slide: 6 }]);
  });

  it('skips, and switches "Always wait for me" for the unit', async () => {
    apiMock.review.mockResolvedValue([awaiting]);
    apiMock.skip.mockResolvedValue({});
    apiMock.putUnit.mockResolvedValue({});
    render(<LearningCheckSection classId="k1" />);
    fireEvent.click(await screen.findByRole('button', { name: /Skip this session/ }));
    await waitFor(() => expect(apiMock.skip).toHaveBeenCalledWith('c1'));
    fireEvent.click(screen.getByRole('switch', { name: 'Always wait for me' }));
    await waitFor(() => expect(apiMock.putUnit).toHaveBeenCalledWith('u1', { alwaysWaitForMe: true }));
  });

  it('uploads slides, refusing the wrong file type first', async () => {
    apiMock.review.mockResolvedValue([]);
    apiMock.uploadSlides.mockResolvedValue({ docId: 'd1', slides: 12, warnings: ['image-only slides 4,5'] });
    render(<LearningCheckSection classId="k1" courseId="u1" />);
    const input = await screen.findByLabelText('Upload slides');
    fireEvent.change(input, { target: { files: [new File(['x'], 'notes.key')] } });
    expect(await screen.findByText(/must be a PDF/)).toBeTruthy();
    expect(apiMock.uploadSlides).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { files: [new File(['x'], 'week3.pdf')] } });
    expect(await screen.findByText(/Read 12 slides/)).toBeTruthy();
    expect(screen.getByText(/image-only slides 4,5/)).toBeTruthy();
    expect(apiMock.uploadSlides.mock.calls[0]![0]).toBe('k1');
  });

  it('shows the summary, top confusion, corrects a sorted answer and saves a note', async () => {
    apiMock.review.mockResolvedValue([{ ...awaiting, status: 'CLOSED' }]);
    apiMock.summary.mockResolvedValue(summary);
    apiMock.responses.mockResolvedValue([{ responseId: 'r1', attempt: 1, channel: 'APP', faceVerified: true, student: 'Student 1', answers: [{ questionId: 'q1', format: 'TYPED', answer: 'It saves space', result: 'MISSED', confidence: 2, gradedBy: 'TALI' }], overrides: [] }]);
    apiMock.override.mockResolvedValue({});
    apiMock.note.mockResolvedValue({});
    render(<LearningCheckSection classId="k1" />);
    expect(await screen.findByText('When is a table in 3NF?')).toBeTruthy();
    expect(screen.getByText(/of 12 anonymous check-out answers|From 12 anonymous/)).toBeTruthy();
    expect(screen.getByText('31')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'TALI got this wrong' }));
    fireEvent.click(screen.getByRole('button', { name: '🌓 Partly' }));
    await waitFor(() => expect(apiMock.override).toHaveBeenCalledWith('r1', 'q1', 'PARTLY'));
    fireEvent.change(screen.getByLabelText('Your note'), { target: { value: 'Half the class was at a field trip' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
    await waitFor(() => expect(apiMock.note).toHaveBeenCalledWith('c1', 'Half the class was at a field trip'));
  });
});
