import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BachMaiPrescriptionSheet } from '../bach-mai-prescription-sheet';

describe('BachMaiPrescriptionSheet (Task 7)', () => {
  it('hiển thị đầy đủ 5 khối chuẩn mẫu Đơn thuốc Bệnh viện Bạch Mai và auto-map thuốc + lời dặn', () => {
    render(
      <BachMaiPrescriptionSheet
        facilityName="Bệnh viện Bạch Mai"
        facilityAddress="78 Đường Giải Phóng, Phương Mai, Đống Đa, Hà Nội"
        departmentLabel="Khám tại nhà"
        prescriptionCode="0192900R1SZC-C"
        patientCode="0001673631"
        orderCode="000045433848"
        patientName="Phạm Đạt"
        dateOfBirth="1977-06-21"
        gender="FEMALE"
        identityDocument="001177001234"
        phone="0912345678"
        insuranceNumber="DN4010012345678"
        address="123 Bạch Mai, Hai Bà Trưng, Hà Nội"
        diagnosis="A77.8 — Sốt phát ban dạng đốm khác"
        prescribedDate="2025-06-21"
        doctorName="BS. Mai Phương Thúy"
        instructions="Uống nhiều nước"
        drugs={[
          {
            medicationName: 'APIRAGAN 150',
            activeIngredient: 'Paracetamol',
            strength: '150 mg',
            medicationType: 'SINGLE_INGREDIENT',
            dosage: '1 gói',
            frequency: '3 lần/ngày (Sáng, Trưa, Chiều)',
            durationDays: 7,
            quantity: 21,
            unit: 'Gói',
          },
          {
            medicationName: 'Lyrica 75mg',
            activeIngredient: 'Pregabalin',
            strength: '75mg',
            medicationType: 'SINGLE_INGREDIENT',
            dosage: '1 viên',
            frequency: 'buổi tối',
            durationDays: 30,
            quantity: 30,
            unit: 'Viên',
          },
        ]}
      />,
    );

    // 1. Header
    expect(screen.getByText('BỘ Y TẾ')).toBeInTheDocument();
    expect(screen.getByText(/Bệnh viện Bạch Mai/i)).toBeInTheDocument();
    expect(screen.getByText(/Mã đơn thuốc điện tử:/i)).toBeInTheDocument();
    expect(screen.getByText('0192900R1SZC-C')).toBeInTheDocument();
    expect(screen.queryByText('Mã Bệnh Nhân')).not.toBeInTheDocument();
    expect(screen.queryByText('Mã Y Lệnh')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'ĐƠN THUỐC' })).toBeInTheDocument();

    // 2. I. THÔNG TIN BỆNH NHÂN
    expect(screen.getByText(/I\. THÔNG TIN BỆNH NHÂN:/i)).toBeInTheDocument();
    expect(screen.getByText('Phạm Đạt')).toBeInTheDocument();
    expect(screen.getByText(/48 tuổi/i)).toBeInTheDocument();
    expect(screen.getByText('Nữ')).toBeInTheDocument();
    expect(screen.queryByText(/Căn cước công dân/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Số BHYT/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Họ tên bố\/mẹ hoặc người đưa trẻ đến khám/i),
    ).not.toBeInTheDocument();
    expect(screen.getByText('0912345678')).toBeInTheDocument();
    expect(screen.getByText(/A77\.8 — Sốt phát ban dạng đốm khác/)).toBeInTheDocument();

    // 3. II. THÔNG TIN ĐƠN THUỐC
    expect(screen.getByText(/II\. THÔNG TIN ĐƠN THUỐC/i)).toBeInTheDocument();
    expect(screen.getByText(/Paracetamol \(APIRAGAN 150 150 mg\)/)).toBeInTheDocument();
    expect(screen.getByText('21')).toBeInTheDocument();
    expect(screen.getByText('Gói')).toBeInTheDocument();
    expect(screen.getByText(/Pregabalin \(Lyrica 75mg\)/)).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
    expect(screen.getByText('Viên')).toBeInTheDocument();
    expect(screen.getByText(/Lời dặn của bác sĩ:/i)).toBeInTheDocument();
    expect(screen.getByText(/Uống nhiều nước/)).toBeInTheDocument();

    // 4. Chữ ký
    expect(screen.getByText('BỆNH NHÂN')).toBeInTheDocument();
    expect(screen.getByText('NGƯỜI GIAO')).toBeInTheDocument();
    expect(screen.getByText('KHOA DƯỢC')).toBeInTheDocument();
    expect(screen.getByText('BÁC SĨ KHÁM BỆNH')).toBeInTheDocument();
    expect(screen.getByText('Ngày 21 tháng 06 năm 2025')).toBeInTheDocument();
    expect(screen.getByText('BS. Mai Phương Thúy')).toBeInTheDocument();

    // 5. Ghi chú
    expect(screen.getByText(/Dùng thuốc theo đơn và đúng hướng dẫn/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Họ tên bố hoặc mẹ bệnh nhân dưới 72 tháng tuổi/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Đơn thuốc có giá trị mua, lĩnh thuốc trong thời hạn tối đa 05 ngày/i),
    ).toBeInTheDocument();
  });
});
