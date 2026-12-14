import { z } from 'zod';

export const loginRoleSchema = z.enum(['PATIENT', 'DOCTOR', 'FACILITY', 'FAMILY', 'ADMIN']);
export type LoginRole = z.infer<typeof loginRoleSchema>;

export const loginSchema = z.object({
  email: z
    .string()
    .min(1, 'Vui lòng nhập địa chỉ email hoặc số điện thoại')
    .refine(
      (val) => {
        const isEmail = z.string().email().safeParse(val).success;
        const isPhone = /^(0[3|5|7|8|9])+([0-9]{8})$|^(\+84|84)[3|5|7|8|9][0-9]{8}$|^\+?1?[0-9]{10}$/.test(
          val.replace(/[\s-]/g, '')
        );
        return isEmail || isPhone;
      },
      { message: 'Email hoặc số điện thoại không đúng định dạng' }
    ),
  password: z
    .string()
    .min(8, 'Mật khẩu phải có ít nhất 8 ký tự')
    .max(64, 'Mật khẩu tối đa 64 ký tự'),
  role: loginRoleSchema.default('FAMILY').optional(),
  rememberMe: z.boolean().optional().default(false),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const registerFamilySchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Họ và tên phải có ít nhất 2 ký tự')
    .max(70, 'Họ và tên tối đa 70 ký tự')
    .regex(/^[\p{L}\s]+$/u, 'Họ và tên chỉ được chứa chữ cái và khoảng trắng'),
  phone: z
    .string()
    .transform((val) => {
      const stripped = val.replace(/\s+/g, '');
      return /^[35789][0-9]{8}$/.test(stripped) ? `0${stripped}` : stripped;
    })
    .refine(
      (val) => /^(\+84|0)[35789][0-9]{8}$/.test(val),
      'Số điện thoại không đúng định dạng Việt Nam'
    ),
  email: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập địa chỉ email đăng nhập')
    .email('Email không đúng định dạng'),
  identityCard: z
    .string()
    .length(12, 'Số CCCD phải có đúng 12 chữ số')
    .regex(/^[0-9]{12}$/, 'Số CCCD chỉ chứa chữ số')
    .optional()
    .or(z.literal('')),
  relationship: z
    .string()
    .min(1, 'Vui lòng chọn vai trò quan hệ trong gia đình')
    .optional(),
  password: z
    .string()
    .min(8, 'Mật khẩu phải có ít nhất 8 ký tự')
    .max(64, 'Mật khẩu tối đa 64 ký tự')
    .regex(/[a-z]/, 'Mật khẩu phải chứa ít nhất 1 chữ thường')
    .regex(/[A-Z]/, 'Mật khẩu phải chứa ít nhất 1 chữ hoa')
    .regex(/[0-9]/, 'Mật khẩu phải chứa ít nhất 1 chữ số')
    .regex(/[^A-Za-z0-9]/, 'Mật khẩu phải chứa ít nhất 1 ký tự đặc biệt')
    .refine((val) => !/\s/.test(val), 'Mật khẩu không được chứa khoảng trắng'),
  confirmPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu'),
  acceptTerms: z.boolean().refine((val) => val === true, {
    message: 'Bạn phải đồng ý với Điều khoản dịch vụ và Chính sách bảo mật',
  }),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Mật khẩu xác nhận không khớp',
  path: ['confirmPassword'],
});
export type RegisterFamilyInput = z.infer<typeof registerFamilySchema>;

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập địa chỉ email')
    .email('Email không đúng định dạng'),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập địa chỉ email')
      .email('Email không đúng định dạng'),
    otp: z
      .string()
      .trim()
      .regex(/^[0-9]{6}$/, 'Mã OTP phải gồm đúng 6 chữ số'),
    newPassword: z
      .string()
      .min(8, 'Mật khẩu mới phải có ít nhất 8 ký tự')
      .max(64, 'Mật khẩu mới tối đa 64 ký tự')
      .regex(/[a-z]/, 'Mật khẩu phải chứa ít nhất 1 chữ thường')
      .regex(/[A-Z]/, 'Mật khẩu phải chứa ít nhất 1 chữ hoa')
      .regex(/[0-9]/, 'Mật khẩu phải chứa ít nhất 1 chữ số')
      .regex(/[^A-Za-z0-9]/, 'Mật khẩu phải chứa ít nhất 1 ký tự đặc biệt'),
    confirmPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu mới'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Mật khẩu xác nhận không khớp',
    path: ['confirmPassword'],
  });
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
