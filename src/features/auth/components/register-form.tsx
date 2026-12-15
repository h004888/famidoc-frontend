'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  Shield,
  User,
} from 'lucide-react';
import { registerFamilySchema } from '../schemas/auth.schema';
import { resolveReturnUrl } from '../return-url';
import { useAuth } from '../context/auth-context';
import { isFamilyPortalRole } from '@/lib/portal-routing';
import { authApi, mapRegistrationErrorToFields } from '@/lib/api/auth.api';
import { ApiError } from '@/lib/http/errors';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FamilyAuthShell } from './family-auth-shell';

export function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedPackage = searchParams.get('packageId');
  const redirectTarget = resolveReturnUrl(searchParams.get('redirect'));
  const { isAuthenticated, isLoading, role } = useAuth();

  // Khi đã đăng nhập bằng tài khoản khách hàng (FAMILY/FAMILY_REP/PATIENT),
  // tự động chuyển thẳng sang luồng chọn bác sĩ / URL đích thay vì đăng ký lại.
  // Tài khoản ADMIN/FACILITY/DOCTOR vẫn thấy biểu mẫu đăng ký khách hàng bình thường.
  useEffect(() => {
    if (!isLoading && isAuthenticated && isFamilyPortalRole(role)) {
      if (redirectTarget) {
        router.replace(redirectTarget);
        return;
      }
      router.replace('/doctors');
    }
  }, [isAuthenticated, isLoading, role, redirectTarget, router]);

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    acceptTerms: false,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);

  // Tính toán độ mạnh mật khẩu real-time
  const pass = formData.password;
  const hasMinLength = pass.length >= 8;
  const hasUpperLower = /[A-Z]/.test(pass) && /[a-z]/.test(pass);
  const hasDigit = /[0-9]/.test(pass);
  const hasSpecial = /[^A-Za-z0-9]/.test(pass);

  const strengthCount = [hasMinLength, hasUpperLower, hasDigit, hasSpecial].filter(Boolean).length;
  const strengthLabels = [
    'Chưa đủ an toàn',
    'Mức độ cơ bản',
    'Mức độ trung bình',
    'Mức độ tốt',
    'Mức độ an toàn cao (Khuyến nghị)',
  ];

  const strengthText =
    pass.length === 0 ? 'Chưa nhập mật khẩu' : strengthLabels[strengthCount] || 'Chưa đủ an toàn';
  const strengthScore = pass.length === 0 ? 0 : strengthCount;
  const showPasswordDetails = isPasswordFocused || pass.length > 0 || Boolean(errors.password);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    // Xóa lỗi của trường tương ứng khi người dùng gõ lại (cải thiện UX sau API 409 error)
    if (errors[name as keyof typeof errors]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name as keyof typeof prev];
        return next;
      });
    }
  };

  // Real-time onBlur field validation
  const handleBlur = (field: keyof typeof formData) => {
    const partialData = { ...formData };
    const result = registerFamilySchema.safeParse(partialData);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === field);
      if (issue) {
        setErrors((prev) => ({ ...prev, [field]: issue.message }));
      } else {
        setErrors((prev) => {
          const next = { ...prev };
          delete next[field];
          return next;
        });
      }
    } else {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const validation = registerFamilySchema.safeParse(formData);
    if (!validation.success) {
      const fieldErrors: Record<string, string> = {};
      validation.error.issues.forEach((issue) => {
        const field = issue.path[0]?.toString() || 'global';
        if (!fieldErrors[field]) {
          fieldErrors[field] = issue.message;
        }
      });
      setErrors(fieldErrors);
      return;
    }

    setLoading(true);
    try {
      const result = await authApi.registerRepresentative({
        fullName: validation.data.fullName,
        phone: validation.data.phone,
        email: validation.data.email,
        password: validation.data.password,
        confirmPassword: validation.data.confirmPassword,
        acceptTerms: validation.data.acceptTerms,
      });

      setLoading(false);
      // Lưu OTP metadata để VerifyEmailOtpView đọc từ sessionStorage
      sessionStorage.setItem(
        'famidoc_pending_otp_meta',
        JSON.stringify(result)
      );
      router.push(`/verify-otp?email=${encodeURIComponent(result.email)}`);
    } catch (err) {
      setLoading(false);
      if (err instanceof ApiError) {
        const fieldErrors = mapRegistrationErrorToFields(err);
        setErrors(fieldErrors);
      } else {
        setErrors({ global: 'Lỗi kết nối máy chủ. Vui lòng thử lại sau.' });
      }
    }
  };

  return (
    <FamilyAuthShell dataPurpose="registration-screen">
      <div className="w-full max-w-[460px] sm:max-w-[540px] lg:max-w-[560px] xl:max-w-[580px] bg-background rounded-3xl p-6 sm:p-8 xl:p-9 shadow-[0_20px_50px_rgba(0,55,193,0.08)] border border-border relative">
        {/* Form Header */}
        <div className="mb-5" data-purpose="card-header">
          {/* Brand Logo (hiển thị trên mobile/tablet khi cột trái ẩn) */}
          <div className="flex lg:hidden items-center gap-2 mb-4">
            <Link
              href="/"
              aria-label="Về trang chủ FamiDoc"
              className="inline-flex items-center min-h-11 py-1"
            >
              <img
                src="/images/logo.png"
                alt="FamiDoc Logo"
                className="h-8 w-auto object-contain"
              />
            </Link>
          </div>

          <h1 className="text-2xl sm:text-[26px] font-bold text-foreground leading-tight tracking-tight">
            Đăng ký tài khoản đại diện gia đình
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1.5 leading-relaxed">
            Quản lý và theo dõi sức khỏe gia đình của bạn một cách dễ dàng hơn.
          </p>
        </div>

        {/* Gói đăng ký đính kèm (nếu có từ URL ?packageId=...) */}
        {preselectedPackage && (
          <div className="mb-3 py-1.5 px-3 rounded-xl bg-primary-soft text-primary text-xs font-semibold flex items-center justify-between border border-primary/20">
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-full bg-success text-on-primary flex items-center justify-center">
                <Check className="size-3" aria-hidden="true" />
              </span>
              <span>
                Đang đăng ký cho gói: <strong className="uppercase">{preselectedPackage}</strong>
              </span>
            </div>
            <Link href="/packages" className="text-xs text-primary underline hover:text-primary-hover min-h-9 inline-flex items-center">
              Đổi gói
            </Link>
          </div>
        )}

        {/* Global error banner (from authApi errors) */}
        {errors.global && (
          <Alert variant="destructive" className="mb-4 rounded-xl border-destructive/30 bg-destructive-subtle text-destructive">
            <AlertDescription className="flex items-center gap-2 text-xs text-destructive">
              <AlertCircle className="size-4 shrink-0 text-destructive" aria-hidden="true" />
              <span className="font-medium">{errors.global}</span>
            </AlertDescription>
          </Alert>
        )}

        {/* Registration Form */}
        <form method="post" onSubmit={handleSubmit} className="space-y-3.5" data-purpose="signup-form">
          {/* Full Name Field */}
          <div className="space-y-1.5" data-purpose="field-fullname">
            <label htmlFor="register-fullname" className="block text-xs sm:text-sm font-semibold text-foreground-secondary">
              Họ và tên người đại diện <span className="text-destructive">*</span>
            </label>
            <div
              className={`relative rounded-xl border transition-all bg-surface-subtle overflow-hidden ${
                errors.fullName
                  ? 'border-destructive ring-1 ring-destructive bg-destructive-subtle/40'
                  : 'border-border focus-within:bg-background focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 hover:border-border-strong'
              }`}
            >
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-muted-foreground">
                <User className="size-4" aria-hidden="true" />
              </span>
              <Input
                id="register-fullname"
                type="text"
                name="fullName"
                autoComplete="name"
                value={formData.fullName}
                onChange={handleChange}
                onBlur={() => handleBlur('fullName')}
                placeholder="Ví dụ: Nguyễn Văn An"
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={errors.fullName ? 'register-fullname-error' : undefined}
                required
                className="w-full h-11 pl-10 pr-4 bg-transparent border-none shadow-none text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-0 focus-visible:border-none"
              />
            </div>
            {errors.fullName && (
              <p id="register-fullname-error" role="alert" className="text-xs text-destructive font-medium mt-0.5">
                {errors.fullName}
              </p>
            )}
          </div>

          {/* Email & Phone Number Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-purpose="field-contacts">
            {/* Email Field */}
            <div className="space-y-1.5">
              <label htmlFor="register-email" className="block text-xs sm:text-sm font-semibold text-foreground-secondary">
                Email đăng nhập <span className="text-destructive">*</span>
              </label>
              <div
                className={`relative rounded-xl border transition-all bg-surface-subtle overflow-hidden ${
                  errors.email
                    ? 'border-destructive ring-1 ring-destructive bg-destructive-subtle/40'
                    : 'border-border focus-within:bg-background focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 hover:border-border-strong'
                }`}
              >
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-muted-foreground">
                  <Mail className="size-4" aria-hidden="true" />
                </span>
                <Input
                  id="register-email"
                  type="email"
                  name="email"
                  autoComplete="email"
                  value={formData.email}
                  onChange={handleChange}
                  onBlur={() => handleBlur('email')}
                  placeholder="example@famidoc.vn"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? 'register-email-error' : undefined}
                  required
                  className="w-full h-11 pl-10 pr-3 bg-transparent border-none shadow-none text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-0 focus-visible:border-none"
                />
              </div>
              {errors.email && (
                <p id="register-email-error" role="alert" className="text-xs text-destructive font-medium mt-0.5">
                  {errors.email}
                </p>
              )}
            </div>

            {/* Phone Number Field with Country Code */}
            <div className="space-y-1.5">
              <label htmlFor="register-phone" className="block text-xs sm:text-sm font-semibold text-foreground-secondary">
                Số điện thoại liên hệ <span className="text-destructive">*</span>
              </label>
              <div
                className={`relative flex rounded-xl border transition-all bg-surface-subtle overflow-hidden ${
                  errors.phone
                    ? 'border-destructive ring-1 ring-destructive bg-destructive-subtle/40'
                    : 'border-border focus-within:bg-background focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 hover:border-border-strong'
                }`}
              >
                <div className="flex items-center pl-3 pr-2 border-r border-border text-foreground-secondary bg-muted text-xs font-medium space-x-1 select-none shrink-0">
                  <Phone className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  <span>+84</span>
                </div>
                <input
                  id="register-phone"
                  type="tel"
                  name="phone"
                  autoComplete="tel"
                  value={formData.phone}
                  onChange={handleChange}
                  onBlur={() => handleBlur('phone')}
                  placeholder="0912 345 678"
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={errors.phone ? 'register-phone-error' : undefined}
                  required
                  className="w-full h-11 px-3 bg-transparent border-none text-sm text-foreground tabular-nums placeholder:text-muted-foreground focus:outline-none focus:ring-0"
                />
              </div>
              {errors.phone && (
                <p id="register-phone-error" role="alert" className="text-xs text-destructive font-medium mt-0.5">
                  {errors.phone}
                </p>
              )}
            </div>
          </div>

          {/* Password & Confirm Password Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-purpose="field-passwords">
            {/* Password Field */}
            <div className="space-y-1.5">
              <label htmlFor="register-password" className="block text-xs sm:text-sm font-semibold text-foreground-secondary">
                Mật khẩu mới <span className="text-destructive">*</span>
              </label>
              <div
                className={`relative rounded-xl border transition-all bg-surface-subtle overflow-hidden ${
                  errors.password
                    ? 'border-destructive ring-1 ring-destructive bg-destructive-subtle/40'
                    : 'border-border focus-within:bg-background focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 hover:border-border-strong'
                }`}
              >
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-muted-foreground">
                  <Lock className="size-4" aria-hidden="true" />
                </span>
                <Input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="new-password"
                  value={formData.password}
                  onChange={handleChange}
                  onFocus={() => setIsPasswordFocused(true)}
                  onBlur={() => handleBlur('password')}
                  placeholder="Tối thiểu 8 ký tự"
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? 'register-password-error' : undefined}
                  required
                  className="w-full h-11 pl-10 pr-11 bg-transparent border-none shadow-none text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-0 focus-visible:border-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Hiện/ẩn mật khẩu"
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 px-3 min-w-11 flex items-center justify-center text-muted-foreground hover:text-foreground focus:outline-none focus-visible:text-primary cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p id="register-password-error" role="alert" className="text-xs text-destructive font-medium mt-0.5">
                  {errors.password}
                </p>
              )}
            </div>

            {/* Confirm Password Field */}
            <div className="space-y-1.5">
              <label htmlFor="register-confirmpassword" className="block text-xs sm:text-sm font-semibold text-foreground-secondary">
                Xác nhận mật khẩu <span className="text-destructive">*</span>
              </label>
              <div
                className={`relative rounded-xl border transition-all bg-surface-subtle overflow-hidden ${
                  errors.confirmPassword
                    ? 'border-destructive ring-1 ring-destructive bg-destructive-subtle/40'
                    : 'border-border focus-within:bg-background focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 hover:border-border-strong'
                }`}
              >
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-muted-foreground">
                  <Lock className="size-4" aria-hidden="true" />
                </span>
                <Input
                  id="register-confirmpassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  name="confirmPassword"
                  autoComplete="new-password"
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  onBlur={() => handleBlur('confirmPassword')}
                  placeholder="Nhập lại mật khẩu"
                  aria-invalid={Boolean(errors.confirmPassword)}
                  aria-describedby={errors.confirmPassword ? 'register-confirmpassword-error' : undefined}
                  required
                  className="w-full h-11 pl-10 pr-11 bg-transparent border-none shadow-none text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-0 focus-visible:border-none"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label="Hiện/ẩn mật khẩu xác nhận"
                  aria-pressed={showConfirmPassword}
                  className="absolute inset-y-0 right-0 px-3 min-w-11 flex items-center justify-center text-muted-foreground hover:text-foreground focus:outline-none focus-visible:text-primary cursor-pointer"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {errors.confirmPassword && (
                <p id="register-confirmpassword-error" role="alert" className="text-xs text-destructive font-medium mt-0.5">
                  {errors.confirmPassword}
                </p>
              )}
            </div>
          </div>

          {/* Password Strength Indicator Panel (Progressive Disclosure) */}
          {showPasswordDetails && (
            <div
              className="rounded-xl bg-surface-subtle p-3 border border-border shadow-xs space-y-2.5"
              data-purpose="password-strength-panel"
            >
              {/* Header Row: Label, Dynamic Multi-segment Progress Bar & Status Badge */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-foreground-secondary">
                    Độ an toàn mật khẩu
                  </span>
                </div>

                {/* 4 Segmented Progress Bar */}
                <div className="flex items-center gap-1.5 flex-1 w-full sm:max-w-[170px] sm:mx-3" aria-hidden="true">
                  {[1, 2, 3, 4].map((seg) => {
                    const isFilled = strengthScore >= seg;
                    const segColor =
                      strengthScore === 1
                        ? 'bg-destructive'
                        : strengthScore === 2
                          ? 'bg-warning'
                          : strengthScore === 3
                            ? 'bg-primary'
                            : 'bg-success';
                    return (
                      <div
                        key={seg}
                        className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
                          isFilled ? segColor : 'bg-border-strong'
                        }`}
                      />
                    );
                  })}
                </div>

                {/* Status Badge Pill */}
                <div
                  aria-live="polite"
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border transition-colors self-start sm:self-auto ${
                    strengthScore === 0
                      ? 'bg-muted text-foreground-secondary border-border'
                      : strengthScore === 1
                        ? 'bg-destructive-subtle text-destructive border-destructive/30'
                        : strengthScore === 2
                          ? 'bg-warning-subtle text-warning-text border-warning/40'
                          : strengthScore === 3
                            ? 'bg-primary-soft text-primary border-primary/20'
                            : 'bg-success-subtle text-emerald-800 border-emerald-200'
                  }`}
                >
                  <Shield className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{strengthText}</span>
                </div>
              </div>

              {/* Criteria Checklist Cards (2-column grid, 12px legible text) */}
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { label: '8+ ký tự', met: hasMinLength },
                  { label: 'Chữ hoa & thường', met: hasUpperLower },
                  { label: 'Chữ số', met: hasDigit },
                  { label: 'Ký tự đặc biệt', met: hasSpecial },
                ].map((crit, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition-all ${
                      crit.met
                        ? 'bg-success-subtle text-emerald-800 border-emerald-200 font-medium'
                        : 'bg-background text-foreground-secondary border-border'
                    }`}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        crit.met
                          ? 'bg-success text-on-primary'
                          : 'border border-border-strong bg-surface-subtle'
                      }`}
                    >
                      {crit.met ? (
                        <Check className="size-2.5" aria-hidden="true" />
                      ) : (
                        <span className="w-1 h-1 rounded-full bg-muted-foreground" />
                      )}
                    </span>
                    <span>{crit.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Terms Checkboxes */}
          <div className="pt-1 space-y-2" data-purpose="terms-checkboxes">
            {errors.acceptTerms && (
              <p id="register-terms-error" role="alert" className="text-xs text-destructive font-medium">
                {errors.acceptTerms}
              </p>
            )}

            <label className="flex items-start gap-2.5 cursor-pointer select-none py-1.5">
              <input
                type="checkbox"
                name="acceptTerms"
                checked={formData.acceptTerms}
                onChange={handleChange}
                aria-invalid={Boolean(errors.acceptTerms)}
                aria-describedby={errors.acceptTerms ? 'register-terms-error' : undefined}
                className="mt-0.5 rounded text-primary accent-primary focus:ring-primary border-border-strong w-4 h-4 cursor-pointer shrink-0"
              />
              <span className="text-xs text-foreground-secondary leading-relaxed">
                Tôi đồng ý với{' '}
                <Link
                  href="/privacy"
                  className="text-primary font-semibold hover:text-primary-hover underline underline-offset-4"
                >
                  Chính sách bảo mật y tế
                </Link>{' '}
                &amp;{' '}
                <Link
                  href="/terms"
                  className="text-primary font-semibold hover:text-primary-hover underline underline-offset-4"
                >
                  Điều khoản dịch vụ Khám bệnh từ xa
                </Link>
                .
              </span>
            </label>
          </div>

          {/* Main CTA Button */}
          <div className="pt-1" data-purpose="submit-button">
            <Button
              type="submit"
              size="xl"
              disabled={loading}
              className="w-full shadow-md shadow-primary/25 cursor-pointer"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                  <span>Đang khởi tạo tài khoản...</span>
                </>
              ) : (
                <span>Đăng ký tài khoản FamiDoc</span>
              )}
            </Button>
          </div>
        </form>

        {/* Card Footer */}
        <div
          className="mt-5 pt-4 border-t border-border flex flex-col items-center justify-center gap-2 text-center"
          data-purpose="card-footer"
        >
          {/* Sign-in Link */}
          <div className="text-xs sm:text-sm text-foreground-secondary">
            Đã có tài khoản?{' '}
            <Link href="/login" className="font-semibold text-primary hover:text-primary-hover hover:underline">
              Đăng nhập ngay
            </Link>
          </div>
          <div className="text-xs text-muted-foreground">
            Bạn là{' '}
            <Link href="/doctor/register" className="font-medium text-primary hover:underline">
              Bác sĩ
            </Link>{' '}
            hoặc{' '}
            <Link href="/facility/login" className="font-medium text-primary hover:underline">
              Cơ sở y tế đối tác
            </Link>
            ?
          </div>
        </div>
      </div>
    </FamilyAuthShell>
  );
}
