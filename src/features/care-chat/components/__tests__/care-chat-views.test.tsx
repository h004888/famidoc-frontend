import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FamilyMessagesView } from '../family-messages-view';
import { DoctorMessagesView } from '../doctor-messages-view';
import { careChatApi, type CareConversationSummaryDto } from '@/lib/api/care-chat.api';

const mockUseFamilySubscriptionGateState = vi.fn();

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/components/layout/family-subscription-gate', () => ({
  useFamilySubscriptionGateState: () => mockUseFamilySubscriptionGateState(),
}));

vi.mock('../../context/care-chat-unread-context', () => ({
  useOptionalCareChatUnread: () => ({
    hasProvider: false,
    totalUnread: 0,
    unreadByContractId: {},
    refreshUnreadSummary: vi.fn(),
    markContractRead: vi.fn().mockResolvedValue(undefined),
    subscribeEvents: () => () => {},
  }),
}));

function makeConv(overrides: Partial<CareConversationSummaryDto> = {}): CareConversationSummaryDto {
  return {
    contractId: 'c-1',
    conversationId: 'conv-1',
    contractNumber: 'MC-2026-01',
    contractStatus: 'ACTIVE',
    careGroupName: 'Nha Be Bi',
    packageName: 'Goi Tre em',
    startDate: '2026-01-01T00:00:00Z',
    endDate: '2026-12-31T00:00:00Z',
    representativeName: 'Nguyen Van A',
    representativePhone: '0900000001',
    doctorId: 'd-1',
    doctorName: 'BS. Minh',
    doctorSpecialty: 'Nhi khoa',
    members: [{ id: 'm-1', fullName: 'Be Bi', relationshipToHead: 'Con', dateOfBirth: null }],
    lastMessageAt: '2026-12-11T10:00:00Z',
    lastMessagePreview: 'Chao bac si',
    unreadCount: 0,
    canSend: true,
    readOnlyReason: null,
    ...overrides,
  };
}

describe('CareChat Views (Multi-package isolation)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('FamilyMessagesView switches thread cleanly when selectedContractId changes and enforces read-only on EXPIRED', async () => {
    const convA = makeConv({ contractId: 'c-a', careGroupName: 'Nha Be Bi', doctorName: 'BS. Minh' });
    const convB = makeConv({
      contractId: 'c-b',
      contractNumber: 'MC-2026-02',
      contractStatus: 'EXPIRED',
      careGroupName: 'Nha Ong Noi',
      doctorName: 'BS. Lan',
      canSend: false,
      readOnlyReason: 'CONTRACT_ENDED',
    });

    vi.spyOn(careChatApi, 'listConversations').mockResolvedValue([convA, convB]);
    const listMsgsSpy = vi
      .spyOn(careChatApi, 'listMessages')
      .mockImplementation(async (contractId) => ({
        conversation: contractId === 'c-a' ? convA : convB,
        items: [],
        nextCursor: null,
        hasMore: false,
      }));

    mockUseFamilySubscriptionGateState.mockReturnValue({
      hasProvider: true,
      isLoadingGate: false,
      selectedContractId: 'c-a',
      setSelectedContractId: vi.fn(),
    });

    const { rerender } = render(<FamilyMessagesView />);
    expect(await screen.findByText('BS. Minh')).toBeTruthy();
    expect(screen.queryByLabelText('Xem lịch sử gói đã kết thúc')).toBeNull();
    expect(screen.queryByText('ACTIVE')).toBeNull();
    expect(screen.queryByText(/MC-2026-01/)).toBeNull();
    expect(screen.queryByText(/Thành viên gói:/)).toBeNull();

    mockUseFamilySubscriptionGateState.mockReturnValue({
      hasProvider: true,
      isLoadingGate: false,
      selectedContractId: 'c-b',
      setSelectedContractId: vi.fn(),
    });
    rerender(<FamilyMessagesView />);

    await waitFor(() => {
      expect(listMsgsSpy).toHaveBeenCalledWith('c-b');
    });
    expect(await screen.findByText('BS. Lan')).toBeTruthy();
    expect(
      screen.getByText(/Gói chăm sóc đã kết thúc — bạn chỉ có thể xem lại lịch sử tin nhắn/i),
    ).toBeTruthy();
  });

  it('FamilyMessagesView filters by EXPIRED tab, searches, and selects ended conversation from sidebar', async () => {
    const convA = makeConv({
      contractId: 'c-a',
      contractStatus: 'ACTIVE',
      careGroupName: 'Nha Be Bi',
      doctorName: 'BS. Minh',
      unreadCount: 1,
    });
    const convB = makeConv({
      contractId: 'c-b',
      contractNumber: 'MC-2026-02',
      contractStatus: 'EXPIRED',
      careGroupName: 'Nha Ong Noi',
      doctorName: 'BS. Lan',
      canSend: false,
      readOnlyReason: 'CONTRACT_ENDED',
    });

    vi.spyOn(careChatApi, 'listConversations').mockResolvedValue([convA, convB]);
    const listMsgsSpy = vi
      .spyOn(careChatApi, 'listMessages')
      .mockImplementation(async (contractId) => ({
        conversation: contractId === 'c-a' ? convA : convB,
        items: [],
        nextCursor: null,
        hasMore: false,
      }));

    mockUseFamilySubscriptionGateState.mockReturnValue({
      hasProvider: true,
      isLoadingGate: false,
      selectedContractId: 'c-a',
      setSelectedContractId: vi.fn(),
    });

    render(<FamilyMessagesView />);
    expect(await screen.findByTestId('family-chat-item-c-a')).toBeTruthy();
    expect(screen.getByTestId('family-chat-item-c-b')).toBeTruthy();

    fireEvent.click(screen.getByTestId('family-chat-filter-EXPIRED'));
    expect(screen.queryByTestId('family-chat-item-c-a')).toBeNull();
    expect(screen.getByTestId('family-chat-item-c-b')).toBeTruthy();

    fireEvent.click(screen.getByTestId('family-chat-item-c-b'));
    await waitFor(() => {
      expect(listMsgsSpy).toHaveBeenCalledWith('c-b');
    });
    expect(await screen.findByText('BS. Lan')).toBeTruthy();
    expect(
      screen.getByText(/Gói chăm sóc đã kết thúc — bạn chỉ có thể xem lại lịch sử tin nhắn/i),
    ).toBeTruthy();
  });

  it('DoctorMessagesView renders two separate entries for two packages of the same family', async () => {
    const convA = makeConv({
      contractId: 'c-1',
      contractNumber: 'MC-2026-01',
      careGroupName: 'Nha Be Bi',
      packageName: 'Goi Tre em',
      unreadCount: 2,
    });
    const convB = makeConv({
      contractId: 'c-2',
      contractNumber: 'MC-2026-02',
      careGroupName: 'Nha Ong Noi',
      packageName: 'Goi Nguoi cao tuoi',
      unreadCount: 1,
    });

    vi.spyOn(careChatApi, 'listConversations').mockResolvedValue([convA, convB]);
    vi.spyOn(careChatApi, 'listMessages').mockImplementation(async (contractId) => ({
      conversation: contractId === 'c-1' ? convA : convB,
      items: [],
      nextCursor: null,
      hasMore: false,
    }));

    render(<DoctorMessagesView />);

    expect(await screen.findByTestId('doctor-chat-item-c-1')).toBeTruthy();
    expect(screen.getByTestId('doctor-chat-item-c-2')).toBeTruthy();

    fireEvent.click(screen.getByTestId('doctor-chat-item-c-2'));
    expect(await screen.findByText('Goi Nguoi cao tuoi', { selector: 'span' })).toBeTruthy();
    expect(screen.queryByText(/MC-2026-02/)).toBeNull();
  });
});
