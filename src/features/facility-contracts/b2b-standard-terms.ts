export interface B2bStandardArticle {
  title: string;
  body: string;
}

export const B2B_LEGAL_BASIS_ITEMS: string[] = [
  'Bộ luật Dân sự số 91/2015/QH13 ngày 24/11/2015;',
  'Luật Thương mại số 36/2005/QH11 ngày 14/06/2005;',
  'Luật Khám bệnh, chữa bệnh số 15/2023/QH15 và Nghị định số 96/2023/NĐ-CP;',
  'Thông tư số 21/2019/TT-BYT, Thông tư số 32/2023/TT-BYT và Thông tư số 26/2025/TT-BYT của Bộ Y tế;',
  'Luật Giao dịch điện tử số 20/2023/QH15 ngày 22/06/2023;',
  'Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định số 356/2025/NĐ-CP.',
];

export function buildB2bStandardArticles(params: {
  facilitySharePercent: number;
  platformSharePercent: number;
  endDateText: string;
}): B2bStandardArticle[] {
  return [
    {
      title: 'Điều 1. Phạm vi và điều kiện hợp tác',
      body: 'Bên B bố trí bác sĩ thực hiện dịch vụ khám tại nhà và tư vấn từ xa qua video theo Hợp đồng 4 Bên; Bên A vận hành nền tảng, thu hộ VietQR qua SePay và đối soát hằng tháng. Bên B phải duy trì hợp đồng này ở trạng thái ACTIVE để cấp tài khoản bác sĩ.',
    },
    {
      title: 'Điều 2. Bác sĩ, thẩm định hai cấp và phân công',
      body: 'Bác sĩ trực thuộc phải nộp đủ hồ sơ hành nghề hợp lệ và hoàn tất thẩm định hai cấp (Bên B cấp 1, Bên A cấp 2). Mặc định mỗi bác sĩ phụ trách tối đa 05 hộ gia đình cùng thời điểm và có quy trình chuyển tiếp khi bác sĩ ngừng phụ trách.',
    },
    {
      title: 'Điều 3. Tỷ lệ chia doanh thu và quyết toán hằng tháng',
      body: `Áp dụng tỷ lệ ${params.facilitySharePercent}% cho Bên B (CSYT) và ${params.platformSharePercent}% phí nền tảng cho Bên A trên số tiền thực thu, phân bổ theo số ngày phục vụ thực tế. Quy trình đối soát hằng tháng: 05 ngày làm việc lập bảng, 05 ngày phản hồi, 03 ngày xử lý sai lệch và 05 ngày chuyển khoản.`,
    },
    {
      title: 'Điều 4. Quyền và nghĩa vụ của Hai Bên',
      body: 'Bên A vận hành ổn định hạ tầng kỹ thuật, đối chiếu thanh toán và không can thiệp chuyên môn y khoa. Bên B duy trì giấy phép hoạt động KBCB, quản lý chất lượng chuyên môn, cập nhật lịch trực và tài khoản thụ hưởng.',
    },
    {
      title: 'Điều 5. Bảo mật thông tin và bảo vệ dữ liệu cá nhân',
      body: 'Tuân thủ Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định số 356/2025/NĐ-CP đối với dữ liệu sức khỏe nhạy cảm; phân quyền truy cập tối thiểu và phối hợp xử lý, bàn giao khi xảy ra sự cố hoặc kết thúc hợp tác.',
    },
    {
      title: 'Điều 6. Ký điện tử, thời hạn và hiệu lực tồn lưu',
      body: `Giao kết bằng chữ ký điện tử Documenso theo Luật Giao dịch điện tử số 20/2023/QH15 (Bên B ký Bước 1, Bên A ký Bước 2) đến hết ngày ${params.endDateText}, không tự động gia hạn. Các nghĩa vụ quyết toán ${params.platformSharePercent}%–${params.facilitySharePercent}% và bảo mật tiếp tục tồn lưu cho đến khi tất toán các Hợp đồng 4 Bên còn hiệu lực.`,
    },
    {
      title: 'Điều 7. Chấm dứt hợp tác và bàn giao',
      body: 'Hợp đồng chỉ chấm dứt thông thường khi không còn Hợp đồng 4 Bên hoặc buổi khám đang mở; trường hợp buộc chấm dứt ngay, Hai Bên lập biên bản bàn giao hộ gia đình, lịch khám, khiếu nại và công nợ quyết toán.',
    },
    {
      title: 'Điều 8. Bất khả kháng, chống giao dịch vòng ngoài, vi phạm và tranh chấp',
      body: 'Nghiêm cấm lôi kéo hoặc giao dịch ngoài nền tảng FamiDoc; vi phạm có thể bị khóa tài khoản, chấm dứt hợp đồng và bồi hoàn thiệt hại (phạt vi phạm tối đa 08% theo Điều 301 Luật Thương mại). Tranh chấp ưu tiên thương lượng hoặc giải quyết tại Tòa án có thẩm quyền tại Việt Nam.',
    },
  ];
}
