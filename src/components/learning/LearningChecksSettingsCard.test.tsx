import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DEFAULT_LEARNING_SETTINGS, type UnitSetting } from '../../lib/learningChecks';

const apiMock = vi.hoisted(() => ({
  getSettings: vi.fn(), putSettings: vi.fn(), units: vi.fn(), putUnit: vi.fn(), startStudy: vi.fn(),
  marksDryRun: vi.fn(), marksApply: vi.fn(), items: vi.fn(), putItemTopic: vi.fn(), exportCsv: vi.fn(),
}));
vi.mock('../../lib/learningChecks', async (orig) => ({ ...(await orig<typeof import('../../lib/learningChecks')>()), learningApi: apiMock }));

import LearningChecksSettingsCard from './LearningChecksSettingsCard';

const unit: UnitSetting = { courseId: 'u1', code: 'BIT 2203', name: 'Databases', enabled: false, alwaysWaitForMe: false, approvalsCount: 0, impactStudy: false, studyStartedAt: null, topics: [{ id: 't1', title: 'Normalisation' }, { id: 't2', title: 'SQL joins' }] };

beforeEach(() => {
  Object.values(apiMock).forEach((f) => f.mockReset());
  apiMock.getSettings.mockResolvedValue({ ...DEFAULT_LEARNING_SETTINGS });
  apiMock.units.mockResolvedValue([unit]);
  apiMock.items.mockResolvedValue([]);
});

const open = async (name: string) => fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${name}`) }));

describe('School Admin → Learning checks card', () => {
  it('loads the settings and saves a change', async () => {
    apiMock.putSettings.mockResolvedValue({});
    render(<LearningChecksSettingsCard />);
    fireEvent.change(await screen.findByLabelText('Welfare contact email'), { target: { value: 'care@baobab.ac.ke' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(apiMock.putSettings).toHaveBeenCalled());
    expect(apiMock.putSettings.mock.calls[0]![0].welfareContact.email).toBe('care@baobab.ac.ke');
  });

  it('blocks saving settings the server would refuse', async () => {
    render(<LearningChecksSettingsCard />);
    fireEvent.change(await screen.findByLabelText('Welfare contact email'), { target: { value: 'not-an-email' } });
    expect((screen.getByRole('button', { name: 'Save settings' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('switches a unit on and starts its impact study after confirming', async () => {
    apiMock.putUnit.mockResolvedValue({});
    apiMock.startStudy.mockResolvedValue({});
    render(<LearningChecksSettingsCard />);
    await open('Units');
    fireEvent.click(await screen.findByRole('switch', { name: 'Learning checks for BIT 2203' }));
    await waitFor(() => expect(apiMock.putUnit).toHaveBeenCalledWith('u1', { enabled: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Topics & study' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start impact study…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(apiMock.startStudy).toHaveBeenCalledWith('u1'));
  });

  it('imports marks: check first, then apply, then tag items with topics', async () => {
    apiMock.marksDryRun.mockResolvedValue({ format: 'generic', counts: { create: 2, update: 0, unchanged: 0, error: 1, total: 3 }, items: ['CAT 1 Q3'], rows: [{ row: 4, student: 'X', item: 'CAT 1 Q3', kind: 'CAT', max: 10, marks: null, topic: null, date: null, action: 'ERROR', message: 'No student at this school with ID or email "X"' }] });
    apiMock.marksApply.mockResolvedValue({ importRunId: 'run1', format: 'generic', counts: { create: 2, update: 0, unchanged: 0, error: 1, total: 3 }, errors: [] });
    apiMock.putItemTopic.mockResolvedValue({});
    render(<LearningChecksSettingsCard />);
    await open('Import marks');
    fireEvent.change(await screen.findByLabelText('Unit for the marks'), { target: { value: 'u1' } });
    const csv = 'student_id,email,item,kind,max,marks,topic\nA1,,CAT 1 Q3,CAT,10,7,Normalisation\n';
    fireEvent.change(screen.getByLabelText('Upload marks CSV'), { target: { files: [Object.assign(new File([csv], 'marks.csv', { type: 'text/csv' }), { text: () => Promise.resolve(csv) })] } });
    await waitFor(() => expect((screen.getByRole('button', { name: /Check file/ }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: /Check file/ }));
    expect(await screen.findByText(/Checked — nothing written yet/)).toBeTruthy();
    expect(screen.getByText(/No student at this school/)).toBeTruthy();
    expect(apiMock.marksDryRun).toHaveBeenCalledWith('u1', csv);
    apiMock.items.mockResolvedValue([{ id: 'i1', courseId: 'u1', courseCode: 'BIT 2203', name: 'CAT 1 Q3', kind: 'CAT', maxMarks: 10, topicId: null, date: null, marks: 2 }]);
    fireEvent.click(screen.getByRole('button', { name: /Apply/ }));
    expect(await screen.findByText(/Marks saved/)).toBeTruthy();
    expect(apiMock.marksApply).toHaveBeenCalledWith('u1', csv);
    fireEvent.change(await screen.findByLabelText('Topic for CAT 1 Q3'), { target: { value: 't1' } });
    await waitFor(() => expect(apiMock.putItemTopic).toHaveBeenCalledWith('i1', 't1'));
  });

  it('downloads the research export', async () => {
    apiMock.exportCsv.mockResolvedValue('pseudonym,session\ns_abc,1\n');
    const createUrl = vi.fn(() => 'blob:x');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    render(<LearningChecksSettingsCard />);
    await open('Research export');
    fireEvent.click(screen.getByRole('button', { name: /Download research export/ }));
    expect(await screen.findByText(/recorded in the audit log/)).toBeTruthy();
    expect(click).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
