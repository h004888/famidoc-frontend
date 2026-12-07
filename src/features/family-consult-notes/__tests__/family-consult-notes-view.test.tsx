import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FamilyConsultNotesView } from '../components/family-consult-notes-view';
import { telehealthApi } from '@/lib/api/telehealth.api';

vi.mock('@/lib/api/telehealth.api', () => ({
  telehealthApi: {
    listFamilyConsultNotes: vi.fn(),
  },
}));

const baseNote = {
  encounterId: 'enc-1',
  relationshipToHead: null,
  doctorName: 'Trần Minh',
  encounterDate: '2026-12-04',
  exerciseAdvice: 'Đi bộ nhẹ 30 phút/ngày',
  warningSigns: null,
  followUpAdvice: null,
  sharedAt: '2026-12-04T03:00:00.000Z',
  createdAt: '2026-12-04T02:00:00.000Z',
  updatedAt: '2026-12-04T03:00:00.000Z',
};

describe('FamilyConsultNotesView', () => {
  it('hiển thị lời dặn và lọc theo thành viên', async () => {
    (telehealthApi.listFamilyConsultNotes as any).mockResolvedValue([
      {
        ...baseNote,
        id: 'n1',
        patientId: 'p1',
        patientName: 'Nguyễn Văn Bố',
        conditionSummary: 'Tăng huyết áp độ 1',
        medicationAdvice: 'Amlodipin 5mg sáng',
        dietAdvice: 'Ăn nhạt, giảm muối',
      },
      {
        ...baseNote,
        id: 'n2',
        patientId: 'p2',
        patientName: 'Nguyễn Thị Con',
        conditionSummary: 'Cảm cúm',
        medicationAdvice: 'Paracetamol khi sốt',
        dietAdvice: null,
      },
    ]);

    render(<FamilyConsultNotesView />);

    await waitFor(() => {
      expect(screen.getByText('Amlodipin 5mg sáng')).toBeTruthy();
    });
    expect(screen.getByText('Paracetamol khi sốt')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Nguyễn Thị Con' }));
    expect(screen.queryByText('Amlodipin 5mg sáng')).toBeNull();
    expect(screen.getByText('Paracetamol khi sốt')).toBeTruthy();
  });

  it('trạng thái trống hướng dẫn đặt lịch Tư vấn Video', async () => {
    (telehealthApi.listFamilyConsultNotes as any).mockResolvedValue([]);
    render(<FamilyConsultNotesView />);
    await waitFor(() => {
      expect(screen.getByText(/Chưa có lời dặn nào/)).toBeTruthy();
    });
    expect(screen.getByRole('link', { name: /Đặt lịch Tư vấn Video/ })).toBeTruthy();
  });
});
