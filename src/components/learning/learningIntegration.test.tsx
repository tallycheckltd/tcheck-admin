import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useState } from 'react';
import type { User } from '../../types';

// One signed-in person per test; the API is mocked (no server).
const auth = vi.hoisted(() => ({ user: null as unknown }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: auth.user }) }));
const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), getText: vi.fn(), postForm: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock('../../lib/api', async (orig) => ({ ...(await orig<typeof import('../../lib/api')>()), api: http }));

import { SchoolSettingsFields } from '../platform/TenantSettingsFields';
import { defaultSettings, type SchoolSettingsValue } from '../platform/tenantSettings';
import { ReportLibrary } from '../../pages/reports/ReportLibrary';
import { ReviewLine } from './ReviewLine';
import { AgentSettingsCard } from '../../pages/admin/TaliAgentsSettings';
import { FollowUpsPage } from '../../pages/admin/FollowUpsPage';
import { LEARNING_FOOTER } from '../../lib/learningChecks';

const as = (role: string, features: Record<string, boolean>) => { auth.user = { id: 'me', role, firstName: 'Wanja', school: { id: 's1', features } } as unknown as User; };
const ON = { learningChecks: true, insights: true };
const OFF = { learningChecks: false, insights: true };

beforeEach(() => { Object.values(http).forEach((f) => f.mockReset()); window.scrollTo = vi.fn() as unknown as typeof window.scrollTo; });

describe('Super admin → tenant settings', () => {
  function Harness() {
    const [v, setV] = useState<SchoolSettingsValue>(defaultSettings);
    return <><SchoolSettingsFields value={v} onChange={setV} /><output data-testid="value">{JSON.stringify(v.features)}</output></>;
  }
  it('has the Learning checks switch, and its settings appear once it is on', () => {
    render(<Harness />);
    expect(screen.queryByText('Learning checks settings')).toBeNull();
    fireEvent.click(screen.getByText('Learning checks').closest('label')!.lastElementChild!);
    expect(JSON.parse(screen.getByTestId('value').textContent!).learningChecks).toBe(true);
    fireEvent.click(screen.getByText('Learning checks settings'));
    fireEvent.change(screen.getByLabelText('Welfare contact name'), { target: { value: 'Counselling office' } });
    expect(JSON.parse(screen.getByTestId('value').textContent!).learningCheckSettings.welfareContact.name).toBe('Counselling office');
  });
});

describe('Report library — learning category', () => {
  const catalogue = {
    names: { units: [], cohorts: [], departments: [] },
    categories: [{ key: 'attendance', label: 'Attendance' }, { key: 'learning', label: 'Learning evidence' }],
    reports: [
      { key: 'unit_overview', title: 'Unit overview', category: 'attendance', blurb: 'Attendance by unit', params: [], defaultPeriod: 'last30' },
      { key: 'learning.units_by_topic', title: 'Learning evidence: units by topic', category: 'learning', blurb: 'Units by weakest topic', params: [], defaultPeriod: 'last30' },
    ],
    featured: ['learning.units_by_topic'], canAsk: false,
  };
  const result = {
    key: 'learning.units_by_topic', title: 'Learning evidence: units by topic', subtitle: 'Last 30 days', summary: [{ label: 'Covered', value: '61%' }],
    columns: [{ key: 'unit', label: 'Unit' }, { key: 'weakest', label: 'Weakest topic' }, { key: 'lecturer', label: 'Lecturer' }, { key: 'n', label: 'Answered', kind: 'number' }],
    rows: [{ unit: 'BIT 2203', weakest: 'Normalisation', lecturer: 'Dr X', n: 31 }], notes: ['Groups under 5 students are hidden.', LEARNING_FOOTER],
  };
  beforeEach(() => {
    http.get.mockImplementation((path: string) => Promise.resolve(path === '/reports/library' ? catalogue : path === '/reports/library/home' ? { tiles: [] } : null));
    http.post.mockResolvedValue({ result });
  });

  it('opens a learning report with the footer and without any lecturer column', async () => {
    as('HOD', ON);
    render(<ReportLibrary />);
    fireEvent.click((await screen.findAllByRole('button', { name: /Learning evidence: units by topic/ }))[0]!);
    expect(await screen.findByText('Normalisation')).toBeTruthy();
    expect(screen.getAllByText(LEARNING_FOOTER)).toHaveLength(1);
    expect(screen.queryByText('Lecturer')).toBeNull();
    expect(screen.queryByText('Dr X')).toBeNull();
  });

  it('shows no learning report when the school has the feature off', async () => {
    as('HOD', OFF);
    render(<ReportLibrary />);
    expect(await screen.findByText('Unit overview')).toBeTruthy();
    expect(screen.queryByText('Learning evidence: units by topic')).toBeNull();
  });
});

describe('Lecturer dashboard line', () => {
  it('says how many checks wait for review and links to the class', async () => {
    http.get.mockResolvedValue({ checks: [{ checkId: 'c1', classId: 'k9', courseId: 'u1', courseCode: 'BIT 2203', status: 'AWAITING_APPROVAL', questions: [], answerKey: {}, recap: [], autoSendAt: null, willAutoSend: false }, { checkId: 'c2', classId: 'k8', courseId: 'u1', courseCode: 'BIT 2203', status: 'CLOSED', questions: [], answerKey: {}, recap: [], autoSendAt: null, willAutoSend: false }] });
    render(<MemoryRouter><ReviewLine /></MemoryRouter>);
    const link = await screen.findByRole('link');
    expect(link.textContent).toMatch(/1 check to review/);
    expect(link.getAttribute('href')).toBe('/attendance/k9#learning-check');
  });
});

describe('Follow-ups', () => {
  const settings = {
    agents: { composer: false, followUp: true, classChanges: false, corrections: false, reports: false, autoMode: false },
    limits: { maxRecipientsNoConfirm: 50, dailySendCap: 500, quietHours: null },
    followUp: { lowRatePercent: 60, minHeld: 4, seriousRatePercent: 40, dropPoints: 25, silenceDays: 10, examRisk: true, nudgeFirst: true, casesPerOwnerPerWeek: 20, paused: false, recoveredPercent: 75, recoveryMinClasses: 4, assignTo: 'queue', remindAfterDays: 3, escalateAfterDays: 7, outcomeAfterDays: 14, ownerUserId: null, loopInLecturer: false, tellStudent: false },
  };
  it('adds the named person, lecturer-in-the-loop and tell-the-student options when Learning checks is on', async () => {
    as('SCHOOL_ADMIN', ON);
    http.get.mockImplementation((path: string) => Promise.resolve(path === '/agent/settings' ? settings : { owners: [{ id: 'p1', name: 'Grace Wambui' }] }));
    http.put.mockResolvedValue({});
    render(<AgentSettingsCard />);
    fireEvent.change(await screen.findByDisplayValue('Nobody yet (the Unassigned list)'), { target: { value: 'person' } });
    const save = screen.getByRole('button', { name: 'Save follow-up rules' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(await screen.findByLabelText('Person who gets new cases'), { target: { value: 'p1' } });
    fireEvent.click(screen.getByLabelText(/Tell the student when a case opens/));
    fireEvent.click(save);
    await waitFor(() => expect(http.put).toHaveBeenCalled());
    expect(http.put.mock.calls[0]![1].followUp).toMatchObject({ assignTo: 'person', ownerUserId: 'p1', tellStudent: true });
  });

  it('keeps those options hidden when Learning checks is off', async () => {
    as('SCHOOL_ADMIN', OFF);
    http.get.mockResolvedValue(settings);
    render(<AgentSettingsCard />);
    await screen.findByDisplayValue('Nobody yet (the Unassigned list)');
    expect(screen.queryByText('One named person')).toBeNull();
    expect(screen.queryByText(/Keep the lecturer in the loop/)).toBeNull();
  });

  it('gives a looped-in lecturer read access with the learning block and a note', async () => {
    as('LECTURER', ON);
    window.history.replaceState(null, '', '/follow-ups?case=f1');
    const kase = { id: 'f1', status: 'OPEN', openedAt: '2026-11-10T08:00:00Z', closedAt: null, student: { name: 'Brian Otieno', studentNumber: 'BIT/1/24' }, reasons: [{ text: 'Missed 4 classes', at: '2026-11-10' }], timeline: [], learning: { answered: 3, offered: 4, covered: ['Normalisation'], missed: ['SQL joins'] } };
    http.get.mockImplementation((path: string) => Promise.resolve(path === '/follow-ups/looped-in' ? { cases: [{ id: 'f1', status: 'OPEN', openedAt: kase.openedAt, courseId: 'u1', student: 'Brian Otieno' }] } : kase));
    http.post.mockResolvedValue({ ...kase, timeline: [{ id: 'e1', kind: 'NOTE', at: '2026-11-15T08:00:00Z', sensitive: false, body: 'He asked me about joins' }] });
    render(<FollowUpsPage />);
    expect(await screen.findByText('SQL joins')).toBeTruthy();
    expect(screen.getByText('Missed 4 classes')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Message the student|Close with outcome|Escalate/ })).toBeNull();
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'He asked me about joins' } });
    fireEvent.click(screen.getByRole('button', { name: /Save note/ }));
    await waitFor(() => expect(http.post).toHaveBeenCalledWith('/follow-ups/looped-in/f1/note', { note: 'He asked me about joins' }));
    expect(await screen.findByText('He asked me about joins', { selector: 'p' })).toBeTruthy();
    window.history.replaceState(null, '', '/');
  });
});
