'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MailCheck,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { authApi, extractCooldownSeconds } from '@/lib/api/auth.api';
import { ApiError } from '@/lib/http/errors';
import { forgotPasswordSchema, resetPasswordSchema } from '../schemas/auth.schema';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type ForgotPasswordStep = 'request' | 'otp' | 'password';

interface ForgotPasswordMeta {
  email: string;
  cooldownUntil: number;
  devOtp?: string;
}

const STORAGE_KEY = 'famidoc_forgot_password_meta';
const COOLDOWN_SECONDS = 60;

function readStoredMeta(): ForgotPasswordMeta | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ForgotPasswordMeta>;
    if (!parsed.email || typeof parsed.email !== 'string') return null;
    return {
      email: parsed.email,
      cooldownUntil: typeof parsed.cooldownUntil === 'number' ? parsed.cooldownUntil : 0,
      devOtp: typeof parsed.devOtp === 'string' ? parsed.devOtp : undefined,
    };
  } catch {
    return null;
  }
}

function writeStoredMeta(meta: ForgotPasswordMeta): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore when sessionStorage is unavailable
  }
}

function clearStoredMeta(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore when sessionStorage is unavailable
  }
}

function getRemainingSeconds(cooldownUntil: number): number {
  const diff = Math.ceil((cooldownUntil - Date.now()) / 1000);
  return diff > 0 ? diff : 0;
}

function mapApiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 429) {
      const secs = extractCooldownSeconds(err);
      return secs
        ? `Vui lòng chờ ${secs} giây trước khi yêu cầu gửi lại mã OTP.`
        : 'Vui lòng chờ trước khi yêu cầu gửi lại mã OTP.';
    }
    if (err.status === 401) {
      return 'Mã OTP không hợp lệ hoặc đã hết hạn. Vui lòng kiểm tra lại hoặc gửi lại mã mới.';
    }
    if (err.status === 503) {
      return 'Hệ thống gửi email đang tạm gián đoạn. Vui lòng thử lại sau ít phút.';
    }
    if (err.message) return err.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function ForgotPasswordForm() {
  const router = useRouter();

  const [step, setStep] = useState<ForgotPasswordStep>('request');
  const [email, setEmail] = useState('');
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    otp?: string;
    newPassword?: string;
    confirmPassword?: string;
  }>({});
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [devOtpDisplay, setDevOtpDisplay] = useState<string | null>(null);

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    const stored = readStoredMeta();
    if (!stored) return;
    setEmail(stored.email);
    setStep('otp');
    setCountdown(getRemainingSeconds(stored.cooldownUntil));
    if (stored.devOtp) {
      setDevOtpDisplay(stored.devOtp);
    }
  }, []);

  useEffect(() => {
    if (step === 'request' || countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step, countdown]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim().toLowerCase();
    const validation = forgotPasswordSchema.safeParse({ email: trimmedEmail });
    if (!validation.success) {
      setError(validation.error.issues[0]?.message || 'Email không hợp lệ');
      return;
    }

    setEmail(trimmedEmail);
    setLoading(true);
    try {
      const result = await authApi.forgotPassword({ email: trimmedEmail });
      const cooldownUntil = Date.now() + COOLDOWN_SECONDS * 1000;
      const devOtp = result?.devOtp;

      writeStoredMeta({ email: trimmedEmail, cooldownUntil, devOtp });
      setDevOtpDisplay(devOtp ?? null);
      setCountdown(COOLDOWN_SECONDS);
      setDigits(['', '', '', '', '', '']);
      setFieldErrors({});
      setResendNotice(null);
      setStep('otp');
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        const remaining = extractCooldownSeconds(err) ?? COOLDOWN_SECONDS;
        const cooldownUntil = Date.now() + remaining * 1000;
        writeStoredMeta({ email: trimmedEmail, cooldownUntil });
        setCountdown(remaining);
        setStep('otp');
        setError(mapApiErrorMessage(err, 'Vui lòng chờ trước khi gửi lại mã OTP.'));
      } else {
        setError(mapApiErrorMessage(err, 'Không thể gửi mã OTP. Vui lòng thử lại.'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (countdown > 0 || resending) return;
    setError(null);
    setResendNotice(null);
    setResending(true);

    try {
      const result = await authApi.forgotPassword({ email });
      const cooldownUntil = Date.now() + COOLDOWN_SECONDS * 1000;
      const devOtp = result?.devOtp;

      writeStoredMeta({ email, cooldownUntil, devOtp });
      if (devOtp) setDevOtpDisplay(devOtp);
      setCountdown(COOLDOWN_SECONDS);
      setResendNotice('Đã gửi lại mã OTP mới tới email của bạn.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        const remaining = extractCooldownSeconds(err) ?? COOLDOWN_SECONDS;
        writeStoredMeta({ email, cooldownUntil: Date.now() + remaining * 1000 });
        setCountdown(remaining);
      }
      setError(mapApiErrorMessage(err, 'Không thể gửi lại mã OTP. Vui lòng thử lại.'));
    } finally {
      setResending(false);
    }
  };

  const handlePasteDigits = (pastedText: string, startIndex: number) => {
    const cleaned = pastedText.replace(/\D/g, '');
    if (!cleaned) return;
    const next = [...digits];
    let lastFilled = startIndex;
    for (let i = 0; i < cleaned.length && startIndex + i < 6; i++) {
      next[startIndex + i] = cleaned[i];
      lastFilled = startIndex + i;
    }
    setDigits(next);
    const focusIdx = Math.min(lastFilled + 1, 5);
    otpInputRefs.current[focusIdx]?.focus();
  };

  const handleOtpChange = (index: number, value: string) => {
    setError(null);
    if (fieldErrors.otp) setFieldErrors((prev) => ({ ...prev, otp: undefined }));

    const cleanVal = value.replace(/\D/g, '');
    if (cleanVal.length > 1) {
      handlePasteDigits(cleanVal, index);
      return;
    }

    const next = [...digits];
    next[index] = cleanVal.slice(-1);
    setDigits(next);
    if (cleanVal && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        const next = [...digits];
        next[index - 1] = '';
        setDigits(next);
        otpInputRefs.current[index - 1]?.focus();
      } else {
        const next = [...digits];
        next[index] = '';
        setDigits(next);
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleVerifyOtpStep = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResendNotice(null);

    const otp = digits.join('');
    if (!/^[0-9]{6}$/.test(otp)) {
      setFieldErrors({ otp: 'Mã OTP phải gồm đúng 6 chữ số' });
      return;
    }

    setFieldErrors({});
    setLoading(true);
    try {
      await authApi.verifyResetOtp({ email, otp });
      setStep('password');
    } catch (err) {
      setError(mapApiErrorMessage(err, 'Mã OTP không hợp lệ hoặc đã hết hạn.'));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const otp = digits.join('');
    const validation = resetPasswordSchema.safeParse({
      email,
      otp,
      newPassword,
      confirmPassword,
    });

    if (!validation.success) {
      const nextErrors: { otp?: string; newPassword?: string; confirmPassword?: string } = {};
      for (const issue of validation.error.issues) {
        const field = issue.path[0];
        if (field === 'otp' && !nextErrors.otp) nextErrors.otp = issue.message;
        if (field === 'newPassword' && !nextErrors.newPassword) nextErrors.newPassword = issue.message;
        if (field === 'confirmPassword' && !nextErrors.confirmPassword) {
          nextErrors.confirmPassword = issue.message;
        }
      }
      if (nextErrors.otp) {
        setFieldErrors({ otp: nextErrors.otp });
        setStep('otp');
        return;
      }
      setFieldErrors(nextErrors);
      if (!nextErrors.newPassword && !nextErrors.confirmPassword) {
        setError(validation.error.issues[0]?.message || 'Dữ liệu không hợp lệ');
      }
      return;
    }

    setLoading(true);
    try {
      await authApi.resetPassword({
        email: validation.data.email,
        otp: validation.data.otp,
        newPassword: validation.data.newPassword,
      });
      clearStoredMeta();
      router.push('/login?reset=success');
    } catch (err) {
      const message = mapApiErrorMessage(err, 'Không thể đặt lại mật khẩu. Vui lòng thử lại.');
      if (err instanceof ApiError && err.status === 401) {
        setStep('otp');
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleUseAnotherEmail = () => {
    clearStoredMeta();
    setStep('request');
    setDigits(['', '', '', '', '', '']);
    setNewPassword('');
    setConfirmPassword('');
    setError(null);
    setFieldErrors({});
    setResendNotice(null);
    setDevOtpDisplay(null);
    setCountdown(0);
  };

  const headerTitle =
    step === 'request'
      ? 'Quên mật khẩu?'
      : step === 'otp'
        ? 'Nhập mã xác thực OTP'
        : 'Tạo mật khẩu mới';

  const headerSubtitle =
    step === 'request'
      ? 'Nhập email đã đăng ký để nhận mã OTP khôi phục tài khoản.'
      : step === 'otp'
        ? 'Nhập mã OTP 6 chữ số đã được gửi tới email của bạn để tiếp tục.'
        : 'Thiết lập mật khẩu mới cho tài khoản của bạn.';

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center p-4 sm:p-6 py-10 text-slate-800 antialiased selection:bg-accent selection:text-primary"
      style={{
        background:
          'radial-gradient(120% 100% at 15% 10%, #FFFFFF 0%, #F4F9FF 38%, #E9F3FE 72%, #DCEBFE 100%)',
      }}
    >
      <div className="w-full max-w-[460px] bg-white rounded-3xl p-6 sm:p-8 xl:p-9 shadow-[0_20px_50px_rgba(0,55,193,0.08)] border border-border">
        <div className="mb-6" data-purpose="card-header">
          <div className="flex items-center justify-between mb-5 pb-4 border-b border-slate-100">
            <Link
              href="/"
              className="inline-flex items-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-transform hover:scale-[1.02]"
              data-purpose="main-logo"
            >
              <img
                src="/images/logo.png"
                alt="FamiDoc Logo"
                className="h-8 w-auto object-contain"
              />
            </Link>

            <div
              className={`inline-flex items-center justify-center w-10 h-10 rounded-xl border ${
                step === 'otp'
                  ? 'bg-emerald-50 border-emerald-200/80 text-emerald-600'
                  : 'bg-accent border-primary/20 text-primary'
              }`}
              aria-hidden="true"
            >
              {step === 'otp' ? (
                <MailCheck className="w-5 h-5" />
              ) : step === 'password' ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <KeyRound className="w-5 h-5" />
              )}
            </div>
          </div>

          <h1 className="text-2xl sm:text-[26px] font-bold text-slate-900 leading-tight tracking-tight">
            {headerTitle}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
            {headerSubtitle}
          </p>
        </div>

        {step === 'request' && (
          <form
            method="post"
            onSubmit={handleRequestOtp}
            className="space-y-5"
            data-purpose="forgot-password-form"
            noValidate
          >
            <div className="space-y-1.5">
              <Label
                htmlFor="forgot-email"
                className="block text-xs sm:text-sm font-semibold text-slate-700"
              >
                Email <span className="text-red-500">*</span>
              </Label>
              <div
                className={`relative rounded-xl border transition-all bg-slate-50/50 overflow-hidden ${
                  error
                    ? 'border-red-500 ring-1 ring-red-500 bg-red-50/20'
                    : 'border-slate-200 focus-within:bg-white focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 hover:border-slate-300'
                }`}
              >
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" aria-hidden="true" />
                </span>
                <Input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="example@famidoc.vn"
                  aria-invalid={Boolean(error)}
                  className="w-full h-11 pl-10 pr-4 bg-transparent border-none shadow-none text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-0 focus-visible:border-none"
                />
              </div>
              {error && (
                <p
                  role="alert"
                  className="text-xs text-red-600 font-medium mt-1 flex items-center gap-1.5"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 sm:h-12 bg-primary hover:bg-primary-hover active:scale-[0.99] text-white font-semibold rounded-xl shadow-md shadow-primary/25 flex items-center justify-center gap-2 transition-all disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer text-sm"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Đang gửi mã OTP...</span>
                </>
              ) : (
                <>
                  <span>Gửi mã xác thực OTP</span>
                  <Send className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>

            <div className="pt-4 border-t border-slate-100 text-center">
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold text-primary hover:text-primary-hover hover:underline transition-colors"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Quay lại đăng nhập</span>
              </Link>
            </div>
          </form>
        )}

        {step === 'otp' && (
          <form
            method="post"
            onSubmit={handleVerifyOtpStep}
            className="space-y-5"
            data-purpose="verify-reset-otp-form"
            noValidate
          >
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-3.5 text-center space-y-1">
              <p className="text-xs font-semibold text-emerald-800">Đã gửi mã OTP tới</p>
              <p className="text-sm font-bold text-slate-900 break-all">{email}</p>
              <p className="text-[11px] text-slate-600">
                Vui lòng kiểm tra hộp thư đến (bao gồm mục Thư rác). Mã có hiệu lực trong 10 phút.
              </p>
              {devOtpDisplay && (
                <p
                  data-testid="dev-otp-hint"
                  className="text-xs font-bold tracking-widest text-primary pt-1"
                >
                  Mã OTP (dev): {devOtpDisplay}
                </p>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 font-medium flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {resendNotice && (
              <div
                role="status"
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 font-medium"
              >
                {resendNotice}
              </div>
            )}

            <div className="space-y-1.5">
              <Label
                htmlFor="reset-otp-slot-0"
                className="block text-xs sm:text-sm font-semibold text-slate-700"
              >
                Mã xác thực OTP (6 chữ số) <span className="text-red-500">*</span>
              </Label>
              <div
                className="grid grid-cols-6 gap-2"
                onPaste={(e) => {
                  const text = e.clipboardData.getData('text');
                  if (text) {
                    e.preventDefault();
                    handlePasteDigits(text, 0);
                  }
                }}
              >
                {digits.map((digit, idx) => (
                  <Input
                    key={idx}
                    id={`reset-otp-slot-${idx}`}
                    ref={(el) => {
                      otpInputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    maxLength={1}
                    value={digit}
                    aria-label={`Chữ số OTP thứ ${idx + 1}`}
                    aria-invalid={Boolean(fieldErrors.otp)}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    className={`h-11 text-center text-base font-bold rounded-xl ${
                      fieldErrors.otp
                        ? 'border-red-500 ring-1 ring-red-500 bg-red-50/20'
                        : 'border-slate-200 bg-slate-50/50 focus:bg-white'
                    }`}
                  />
                ))}
              </div>
              {fieldErrors.otp && (
                <p role="alert" className="text-xs text-red-600 font-medium flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.otp}</span>
                </p>
              )}
            </div>

            <div className="space-y-2.5">
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 sm:h-12 bg-primary hover:bg-primary-hover active:scale-[0.99] text-white font-semibold rounded-xl shadow-md shadow-primary/25 flex items-center justify-center gap-2 transition-all disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer text-sm"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Đang xác thực mã OTP...</span>
                  </>
                ) : (
                  <>
                    <span>Tiếp tục</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </>
                )}
              </button>

              <Button
                type="button"
                variant="outline"
                disabled={countdown > 0 || resending}
                onClick={handleResendOtp}
                className="w-full h-11 rounded-xl border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold tabular-nums cursor-pointer disabled:opacity-60"
              >
                {resending
                  ? 'Đang gửi lại mã...'
                  : countdown > 0
                    ? `Gửi lại mã (${countdown}s)`
                    : 'Gửi lại mã OTP'}
              </Button>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs sm:text-sm">
              <button
                type="button"
                onClick={handleUseAnotherEmail}
                className="font-semibold text-primary hover:text-primary-hover hover:underline cursor-pointer"
              >
                Dùng email khác
              </button>
              <Link
                href="/login"
                className="font-semibold text-slate-600 hover:text-slate-900 hover:underline"
              >
                Quay lại đăng nhập
              </Link>
            </div>
          </form>
        )}

        {step === 'password' && (
          <form
            method="post"
            onSubmit={handleResetPassword}
            className="space-y-5"
            data-purpose="reset-password-form"
            noValidate
          >
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-600">
              <span>
                Tài khoản: <strong className="text-slate-900 break-all">{email}</strong>
              </span>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 font-medium flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label
                htmlFor="reset-new-password"
                className="block text-xs sm:text-sm font-semibold text-slate-700"
              >
                Mật khẩu mới <span className="text-red-500">*</span>
              </Label>
              <div
                className={`relative rounded-xl border transition-all bg-slate-50/50 overflow-hidden ${
                  fieldErrors.newPassword
                    ? 'border-red-500 ring-1 ring-red-500 bg-red-50/20'
                    : 'border-slate-200 focus-within:bg-white focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15'
                }`}
              >
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" aria-hidden="true" />
                </span>
                <Input
                  id="reset-new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (fieldErrors.newPassword) {
                      setFieldErrors((prev) => ({ ...prev, newPassword: undefined }));
                    }
                    if (error) setError(null);
                  }}
                  placeholder="Tối thiểu 8 ký tự (hoa, thường, số, đặc biệt)"
                  aria-invalid={Boolean(fieldErrors.newPassword)}
                  className="w-full h-11 pl-10 pr-10 bg-transparent border-none shadow-none text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-0 focus-visible:border-none"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  aria-label={showNewPassword ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.newPassword && (
                <p role="alert" className="text-xs text-red-600 font-medium flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.newPassword}</span>
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="reset-confirm-password"
                className="block text-xs sm:text-sm font-semibold text-slate-700"
              >
                Xác nhận mật khẩu mới <span className="text-red-500">*</span>
              </Label>
              <div
                className={`relative rounded-xl border transition-all bg-slate-50/50 overflow-hidden ${
                  fieldErrors.confirmPassword
                    ? 'border-red-500 ring-1 ring-red-500 bg-red-50/20'
                    : 'border-slate-200 focus-within:bg-white focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15'
                }`}
              >
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                </span>
                <Input
                  id="reset-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (fieldErrors.confirmPassword) {
                      setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                    }
                    if (error) setError(null);
                  }}
                  placeholder="Nhập lại mật khẩu mới"
                  aria-invalid={Boolean(fieldErrors.confirmPassword)}
                  className="w-full h-11 pl-10 pr-10 bg-transparent border-none shadow-none text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-0 focus-visible:border-none"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  aria-label={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.confirmPassword && (
                <p role="alert" className="text-xs text-red-600 font-medium flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.confirmPassword}</span>
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 sm:h-12 bg-primary hover:bg-primary-hover active:scale-[0.99] text-white font-semibold rounded-xl shadow-md shadow-primary/25 flex items-center justify-center gap-2 transition-all disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer text-sm"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Đang đặt lại mật khẩu...</span>
                </>
              ) : (
                <span>Đặt lại mật khẩu</span>
              )}
            </button>
          </form>
        )}
      </div>

      <p className="mt-6 text-center text-xs text-slate-500">
        Cần hỗ trợ khôi phục tài khoản? Liên hệ tổng đài{' '}
        <span className="font-semibold text-slate-700 tabular-nums">1900 6868</span>
      </p>
    </div>
  );
}
