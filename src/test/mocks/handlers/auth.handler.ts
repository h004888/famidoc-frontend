import { http, HttpResponse } from 'msw';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

export const authHandlers = [
  http.post(`${API_URL}/api/v1/auth/login`, async ({ request }) => {
    const body = (await request.json()) as { phone?: string; email?: string; password?: string; role?: string };
    const credential = body.email || body.phone;
    if (!credential || !body.password) {
      return HttpResponse.json({ message: 'Thiếu email hoặc mật khẩu' }, { status: 400 });
    }
    if (body.password === 'WrongPassword') {
      return HttpResponse.json({ message: 'Email hoặc mật khẩu không chính xác' }, { status: 401 });
    }
    return HttpResponse.json({
      token: 'jwt-mock-token-family-123456',
      user: {
        id: 'usr-1001',
        fullName: 'Nguyễn Văn An',
        phone: body.phone || '0912345678',
        email: body.email || 'an.nguyen@famidoc.vn',
        role: body.role || 'FAMILY',
      },
    }, { status: 200 });
  }),

  http.post(`${API_URL}/api/v1/auth/register-representative`, async ({ request }) => {
    const body = (await request.json()) as { phone?: string; fullName?: string; identityCard?: string };
    if (!body.phone || !body.fullName || !body.identityCard) {
      return HttpResponse.json({ message: 'Vui lòng điền đủ thông tin bắt buộc' }, { status: 400 });
    }
    return HttpResponse.json({
      id: 'usr-new-002',
      message: 'Đăng ký tài khoản đại diện thành công',
      status: 'ACTIVE',
    }, { status: 201 });
  }),

  http.post(`${API_URL}/api/v1/auth/forgot-password`, async ({ request }) => {
    const body = (await request.json()) as { email?: string };
    if (!body.email) {
      return HttpResponse.json({ message: 'Vui lòng cung cấp email' }, { status: 400 });
    }
    return HttpResponse.json({
      message: `A confirmation email has been sent to ${body.email}`,
      success: true,
      devOtp: '123456',
    }, { status: 201 });
  }),

  http.post(`${API_URL}/api/v1/auth/verify-reset-otp`, async ({ request }) => {
    const body = (await request.json()) as { email?: string; otp?: string };
    if (!body.email || !body.otp) {
      return HttpResponse.json({ message: 'Dữ liệu không hợp lệ' }, { status: 400 });
    }
    if (body.otp !== '123456') {
      return HttpResponse.json({ message: 'Invalid or expired OTP' }, { status: 401 });
    }
    return HttpResponse.json({
      message: 'OTP verified successfully',
      success: true,
    }, { status: 200 });
  }),

  http.post(`${API_URL}/api/v1/auth/reset-password`, async ({ request }) => {
    const body = (await request.json()) as { email?: string; otp?: string; newPassword?: string };
    if (!body.email || !body.otp || !body.newPassword) {
      return HttpResponse.json({ message: 'Dữ liệu không hợp lệ' }, { status: 400 });
    }
    if (body.otp !== '123456') {
      return HttpResponse.json({ message: 'Invalid or expired OTP' }, { status: 401 });
    }
    return HttpResponse.json({
      message: 'Update password successfully',
      success: true,
    }, { status: 200 });
  }),
];
