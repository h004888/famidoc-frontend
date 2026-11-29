export interface StartVisitValidationInput {
  visitAddress: string;
  primaryInformant: string;
  otherInformantName: string;
  otherInformantRelation: string;
  members: Array<{ id: string }>;
  attendanceMap: Record<
    string,
    { attendanceStatus: 'PRESENT' | 'ABSENT' | 'EXAMINED'; absenceReason: string }
  >;
}

export function validateStartVisit(
  form: StartVisitValidationInput,
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!form.visitAddress.trim()) {
    errors.visitAddress = 'Vui lòng nhập địa điểm khám.';
  }

  if (!form.primaryInformant.trim()) {
    errors.primaryInformant = 'Vui lòng chọn người cung cấp thông tin chính.';
  } else if (form.primaryInformant === 'OTHER') {
    if (!form.otherInformantName.trim()) {
      errors.otherInformantName = 'Vui lòng nhập họ tên người cung cấp thông tin.';
    }
    if (!form.otherInformantRelation.trim()) {
      errors.otherInformantRelation = 'Vui lòng nhập quan hệ với người bệnh.';
    }
  }

  let presentOrExaminedCount = 0;
  for (const member of form.members) {
    const state = form.attendanceMap[member.id];
    const status = state?.attendanceStatus ?? 'PRESENT';
    if (status === 'ABSENT') {
      if (!state?.absenceReason?.trim()) {
        errors[`absenceReason.${member.id}`] = 'Vui lòng ghi lý do vắng mặt.';
      }
    } else {
      presentOrExaminedCount += 1;
    }
  }

  if (form.members.length > 0 && presentOrExaminedCount === 0) {
    errors.participants = 'Cần ít nhất 1 thành viên có mặt.';
  }

  return errors;
}
