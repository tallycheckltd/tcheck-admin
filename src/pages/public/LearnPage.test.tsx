import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LearnPage } from './LearnPage';
import type { AnswerResult, PublicLearn } from '../../lib/learningChecks';

const TOKEN = 'tok_abcdefghijklmnopqrstuvwxyz';
const check: PublicLearn = {
  school: { name: 'Baobab University', logo: null },
  student: { firstName: 'Amina' },
  check: {
    responseId: 'r1', attempt: 1, answered: [], checkId: 'c1', courseCode: 'BIT 2203', courseName: 'Databases', classDate: '2026-11-12',
    questions: [
      { questionId: 'q1', variantId: 'q1a', format: 'TAP', seconds: 30, tap: { kind: 'MCQ', prompt: 'Why normalise a table?', options: [{ id: 'xa1', text: 'To remove redundancy' }, { id: 'xb2', text: 'To add columns' }, { id: 'xc3', text: 'To slow queries' }] } },
      { questionId: 'q2', variantId: 'q2b', format: 'TYPED', seconds: 90, typed: { prompt: 'Explain 2NF in a sentence.' } },
    ],
  },
};

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

function renderPage() {
  return render(<MemoryRouter initialEntries={[`/learn/${TOKEN}`]}><Routes><Route path="/learn/:webToken" element={<LearnPage />} /></Routes></MemoryRouter>);
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => { vi.unstubAllGlobals(); });

async function answerFirstQuestion() {
  fireEvent.click(await screen.findByRole('button', { name: 'Start' }));
  fireEvent.click(screen.getByRole('radio', { name: 'To remove redundancy' }));
  fireEvent.change(screen.getByRole('slider'), { target: { value: '4' } });
  fireEvent.click(screen.getByRole('button', { name: 'Check my answer' }));
}

describe('LearnPage (no-phone)', () => {
  it('runs intro → answer → how sure → result → typed → done', async () => {
    const right: AnswerResult = { result: 'RIGHT', feedback: { why: 'It removes repeated data.', slide: 7 }, encouragement: { id: 'e1', text: 'Nice one, Amina.' }, done: false, gradedBy: 'KEY' };
    const partly: AnswerResult = { result: 'PARTLY', feedback: { missing: 'Partial dependency on the key.', slide: 9 }, encouragement: { id: 'e2', text: 'Close.' }, milestone: { text: '3 class days in a row!' }, done: true, gradedBy: 'TALI' };
    fetchMock.mockImplementationOnce(() => json(check)).mockImplementationOnce(() => json(right)).mockImplementationOnce(() => json(partly));
    renderPage();

    expect(await screen.findByText(/Hi Amina/)).toBeTruthy();
    expect(screen.getByText(/2 questions/)).toBeTruthy();
    expect(screen.getByText(/about 2 minutes/)).toBeTruthy();
    expect(screen.getByText(/no notes, no searching/i)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Start' }));
    expect(screen.getByText(/⏱ 0:30/)).toBeTruthy();
    // No "how sure" until there is an answer, and no sending until it is set.
    expect(screen.queryByRole('slider')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'To remove redundancy' }));
    expect((screen.getByRole('button', { name: 'Check my answer' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByRole('slider'), { target: { value: '4' } });
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('4, Sure');
    fireEvent.click(screen.getByRole('button', { name: 'Check my answer' }));

    expect(await screen.findByText('Right')).toBeTruthy();
    expect(screen.getByText('It removes repeated data.')).toBeTruthy();
    expect(screen.getByText(/From slide 7/)).toBeTruthy();
    expect(screen.getByText('Nice one, Amina.')).toBeTruthy();
    const sent = JSON.parse((fetchMock.mock.calls[1]![1] as RequestInit).body as string);
    expect(sent).toMatchObject({ responseId: 'r1', questionId: 'q1', variantId: 'q1a', answer: 'xa1', confidence: 4 });
    expect(typeof sent.elapsedMs).toBe('number');
    expect(String(fetchMock.mock.calls[1]![0])).toContain(`/public/learn/${TOKEN}/answer`);

    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: 'No partial dependency on part of the key' } });
    fireEvent.change(screen.getByRole('slider'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check my answer' }));
    expect(await screen.findByText('Partly')).toBeTruthy();
    expect(screen.getByText(/Partial dependency on the key/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(await screen.findByText('Done, Amina')).toBeTruthy();
    expect(screen.getByText('3 class days in a row!')).toBeTruthy();
  });

  it('keeps the answer on screen when sending fails, then retries', async () => {
    const missed: AnswerResult = { result: 'MISSED', feedback: { wrong: 'Normalising does not add columns.', modelAnswer: 'It removes redundancy.', slide: 7 }, encouragement: null, done: false, gradedBy: 'KEY' };
    fetchMock.mockImplementationOnce(() => json(check)).mockImplementationOnce(() => Promise.reject(new Error('offline'))).mockImplementationOnce(() => json(missed));
    renderPage();
    await answerFirstQuestion();
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'To remove redundancy' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Check my answer' }));
    expect(await screen.findByText('Not yet')).toBeTruthy();
    expect(screen.getByText(/It removes redundancy\./)).toBeTruthy();
  });

  it('while the check is open, a missed answer gets a hint and when the answer opens, never the answer', async () => {
    const held: AnswerResult = { result: 'MISSED', feedback: { wrong: 'Normalising does not add columns.', hint: 'Have another look at slide 7.', revealAt: '2026-11-20T20:59:59Z', slide: 7 }, encouragement: null, done: false, gradedBy: 'KEY' };
    fetchMock.mockImplementationOnce(() => json(check)).mockImplementationOnce(() => json(held));
    renderPage();
    await answerFirstQuestion();
    expect(await screen.findByText(/Have another look at slide 7/)).toBeTruthy();
    expect(screen.getByText(/full answer opens/)).toBeTruthy();
    expect(screen.queryByText(/A good answer/)).toBeNull();
  });

  it('a student who missed the class sees the recap only after the last answer', async () => {
    const one = { ...check, consentAsked: false, check: { ...check.check, recap: [{ text: 'OLD: must never show first' }], questions: [check.check.questions[0]!] } };
    const last: AnswerResult = { result: 'RIGHT', feedback: { why: 'Yes.', slide: 7 }, encouragement: null, done: true, gradedBy: 'KEY', recap: [{ text: 'Normal forms reduce redundancy.', slide: 1 }] };
    fetchMock.mockImplementationOnce(() => json(one)).mockImplementationOnce(() => json(last)).mockImplementationOnce(() => Promise.resolve(new Response(null, { status: 200 })));
    renderPage();
    expect(await screen.findByRole('button', { name: 'Start' })).toBeTruthy();
    expect(screen.queryByText(/recap|OLD/i)).toBeNull();
    await answerFirstQuestion();
    fireEvent.click(await screen.findByRole('button', { name: 'Finish' }));
    expect(await screen.findByText('Normal forms reduce redundancy.')).toBeTruthy();
    // The optional research question, once, at the end.
    fireEvent.click(screen.getByRole('button', { name: "Yes, that's fine" }));
    await waitFor(() => expect(String(fetchMock.mock.calls[2]![0])).toContain(`/public/learn/${TOKEN}/consent`));
  });

  it('stops and shows the welfare contact on a distress answer', async () => {
    const welfare: AnswerResult = { result: null, feedback: { slide: null }, encouragement: null, done: true, gradedBy: null, welfare: { message: 'It sounds like things might be hard right now.', contact: { name: 'Counselling office', email: 'care@baobab.ac.ke', phone: '0700 000 000' } } };
    fetchMock.mockImplementationOnce(() => json(check)).mockImplementationOnce(() => json(welfare));
    renderPage();
    await answerFirstQuestion();
    expect(await screen.findByText('Counselling office')).toBeTruthy();
    expect(screen.getByText(/things might be hard/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Next question|Finish/ })).toBeNull();
  });

  it('shows "your lecturer will see this one" when an answer could not be sorted', async () => {
    fetchMock.mockImplementationOnce(() => json(check)).mockImplementationOnce(() => json({ result: null, feedback: { slide: null }, encouragement: null, done: false, gradedBy: 'FALLBACK' }));
    renderPage();
    await answerFirstQuestion();
    expect(await screen.findByText(/Your lecturer will read this one/)).toBeTruthy();
  });

  it('explains a bad or closed link', async () => {
    fetchMock.mockImplementationOnce(() => json({ error: 'This link is not valid' }, 404));
    renderPage();
    await waitFor(() => expect(screen.getByText(/isn’t valid/)).toBeTruthy());
  });

  it('never uses the banned words', async () => {
    fetchMock.mockImplementationOnce(() => json(check));
    const { container } = renderPage();
    await screen.findByText(/Hi Amina/);
    expect(container.textContent).not.toMatch(/engagement|assistant|score/i);
  });
});
