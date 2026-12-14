'use client';

import React, { useState } from 'react';
import { AlertCircle, ArrowRight, BadgeCheck, CheckCircle2, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { submitConsultationLeadAction } from '../actions/submit-consultation-lead';
import type { LandingPackageItem } from '../types';

export interface LandingCtaBannerProps {
  packages?: LandingPackageItem[];
}

export function LandingCtaBanner({ packages = [] }: LandingCtaBannerProps = {}) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [preferredPackageId, setPreferredPackageId] = useState<string>('');
  const [healthNeeds, setHealthNeeds] = useState('');
  const [isPending, setIsPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setFieldErrors({});

    const cleanPhone = phone.replace(/[\s.-]/g, '');
    setIsPending(true);

    const res = await submitConsultationLeadAction({
      fullName: fullName.trim(),
      phone: cleanPhone,
      email: email.trim(),
      healthNeeds: healthNeeds.trim(),
      preferredPackageId: preferredPackageId || undefined,
    });

    setIsPending(false);

    if (res.success) {
      const ticketNote = res.ticketId ? ` (Mã tiếp nhận: ${res.ticketId})` : '';
      setMessage({
        text: `Đăng ký thành công${ticketNote}! Bác sĩ cố vấn trưởng sẽ liên lạc với gia đình bạn trong 15 phút.`,
        isError: false,
      });
      setFullName('');
      setPhone('');
      setEmail('');
      setHealthNeeds('');
    } else {
      if (res.errors) {
        setFieldErrors(res.errors);
      } else {
        setMessage({
          text:
            res.message ||
            'Vui lòng kiểm tra lại thông tin gửi tới bác sĩ.',
          isError: true,
        });
      }
    }
  };

  return (
    <section className="relative py-20 bg-primary-soft border-t border-border text-foreground overflow-hidden">
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Text */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-background border border-primary/20 text-primary text-xs font-semibold">
              <BadgeCheck className="size-4 text-success shrink-0" strokeWidth={2} aria-hidden="true" />
              <span>Đồng Hành Sức Khỏe Y Học Gia Đình 24/7</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight text-foreground text-balance">
              Trao Gửi Sức Khỏe Gia Đình Cho Bác Sĩ Tận Tâm Hôm Nay
            </h2>

            <p className="text-base text-muted-foreground leading-relaxed font-normal text-pretty">
              Đăng ký để nhận tư vấn từ Bác sĩ Trưởng ban chuyên môn. Chúng tôi sẽ phân bổ bác sĩ gia đình phù hợp nhất với vị trí và tiền sử sức khỏe của{' '}
              gia đình&nbsp;bạn.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <a
                href="tel:19008821"
                className="px-6 py-3.5 rounded-md bg-background hover:bg-surface-subtle border border-border-strong text-primary font-bold text-sm shadow-xs flex items-center gap-2.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                aria-label="Hotline: 1900 8821"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-destructive" />
                <span>Hotline: 1900 8821</span>
              </a>

              <div className="text-xs text-foreground-secondary flex items-center gap-1.5 px-3 py-2 rounded-md bg-background border border-border">
                <Clock className="size-4 text-success shrink-0" strokeWidth={2} aria-hidden="true" />
                <span>Phản hồi nhanh trong 15 phút</span>
              </div>
            </div>
          </div>

          {/* Right: Clean Clinical Intake Form */}
          <div className="lg:col-span-6">
            <div className="bg-background text-foreground rounded-xl p-6 sm:p-8 border border-border shadow-xl">
              <div className="mb-6 space-y-1">
                <h3 className="text-xl font-bold text-foreground text-balance">
                  Đăng Ký Tư Vấn Bác Sĩ Miễn Phí
                </h3>
                <p className="text-xs text-muted-foreground">
                  Điền thông tin bên dưới, Bác sĩ gia đình sẽ liên hệ trực tiếp hỗ trợ bạn.
                </p>
              </div>

              {message && (
                <div
                  role="status"
                  className={`p-3 rounded-md mb-4 text-xs font-medium flex items-center gap-2 ${
                    message.isError
                      ? 'bg-destructive-subtle border border-destructive/20 text-destructive'
                      : 'bg-success-subtle border border-success/20 text-success'
                  }`}
                >
                  {message.isError ? (
                    <AlertCircle className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                  )}
                  <span>{message.text}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="cta-fullname"
                    className="block text-xs font-semibold text-foreground-secondary mb-1"
                  >
                    Họ và tên người đại diện <span className="text-destructive" aria-hidden="true">*</span>{' '}
                    <span className="font-normal text-muted-foreground">(bắt buộc)</span>
                  </label>
                  <input
                    id="cta-fullname"
                    type="text"
                    autoComplete="name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    aria-invalid={Boolean(fieldErrors.fullName?.[0])}
                    aria-describedby={fieldErrors.fullName?.[0] ? 'cta-fullname-error' : undefined}
                    placeholder="Ví dụ: Nguyễn Văn An"
                    className={`w-full h-11 px-3.5 rounded-md border bg-background text-foreground placeholder:text-placeholder text-sm focus:ring-[3px] transition-all outline-none ${
                      fieldErrors.fullName?.[0]
                        ? 'border-destructive focus:border-destructive focus:ring-destructive/20'
                        : 'border-border-strong focus:border-ring focus:ring-ring/20'
                    }`}
                  />
                  {fieldErrors.fullName?.[0] && (
                    <p id="cta-fullname-error" role="alert" className="mt-1 text-xs text-destructive">
                      {fieldErrors.fullName[0]}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="cta-phone"
                      className="block text-xs font-semibold text-foreground-secondary mb-1"
                    >
                      Số điện thoại liên hệ <span className="text-destructive" aria-hidden="true">*</span>{' '}
                      <span className="font-normal text-muted-foreground">(bắt buộc)</span>
                    </label>
                    <input
                      id="cta-phone"
                      type="tel"
                      autoComplete="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      aria-invalid={Boolean(fieldErrors.phone?.[0])}
                      aria-describedby={fieldErrors.phone?.[0] ? 'cta-phone-error' : undefined}
                      placeholder="Ví dụ: 0912345678"
                      className={`w-full h-11 px-3.5 rounded-md border bg-background text-foreground placeholder:text-placeholder text-sm focus:ring-[3px] transition-all outline-none ${
                        fieldErrors.phone?.[0]
                          ? 'border-destructive focus:border-destructive focus:ring-destructive/20'
                          : 'border-border-strong focus:border-ring focus:ring-ring/20'
                      }`}
                    />
                    {fieldErrors.phone?.[0] && (
                      <p id="cta-phone-error" role="alert" className="mt-1 text-xs text-destructive">
                        {fieldErrors.phone[0]}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="cta-email"
                      className="block text-xs font-semibold text-foreground-secondary mb-1"
                    >
                      Email nhận phản hồi <span className="font-normal text-muted-foreground">(tùy chọn)</span>
                    </label>
                    <input
                      id="cta-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      aria-invalid={Boolean(fieldErrors.email?.[0])}
                      aria-describedby={fieldErrors.email?.[0] ? 'cta-email-error' : undefined}
                      placeholder="Ví dụ: an.nguyen@famidoc.vn"
                      className={`w-full h-11 px-3.5 rounded-md border bg-background text-foreground placeholder:text-placeholder text-sm focus:ring-[3px] transition-all outline-none ${
                        fieldErrors.email?.[0]
                          ? 'border-destructive focus:border-destructive focus:ring-destructive/20'
                          : 'border-border-strong focus:border-ring focus:ring-ring/20'
                      }`}
                    />
                    {fieldErrors.email?.[0] && (
                      <p id="cta-email-error" role="alert" className="mt-1 text-xs text-destructive">
                        {fieldErrors.email[0]}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cta-package"
                    className="block text-xs font-semibold text-foreground-secondary mb-1"
                  >
                    Gói dịch vụ quan tâm
                  </label>
                  <select
                    id="cta-package"
                    value={preferredPackageId}
                    onChange={(e) => setPreferredPackageId(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-md border border-border-strong bg-surface-subtle hover:bg-background focus:bg-background text-foreground text-sm focus:border-ring focus:ring-[3px] focus:ring-ring/20 transition-all outline-none"
                  >
                    <option value="">Tư vấn chọn gói phù hợp nhất</option>
                    {packages.map((pkg) => (
                      <option key={pkg.id} value={pkg.id}>
                        {pkg.packageName} ({pkg.durationMonths} Tháng • Tối đa {pkg.maxMembers} người)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="cta-health-needs"
                    className="block text-xs font-semibold text-foreground-secondary mb-1"
                  >
                    Nhu cầu chăm sóc sức khỏe gia đình <span className="font-normal text-muted-foreground">(tùy chọn)</span>
                  </label>
                  <textarea
                    id="cta-health-needs"
                    rows={2}
                    value={healthNeeds}
                    onChange={(e) => setHealthNeeds(e.target.value)}
                    aria-invalid={Boolean(fieldErrors.healthNeeds?.[0])}
                    aria-describedby={fieldErrors.healthNeeds?.[0] ? 'cta-health-needs-error' : undefined}
                    placeholder="Ví dụ: Gia đình có bố mẹ lớn tuổi cần theo dõi huyết áp định kỳ tại nhà."
                    className={`w-full px-3.5 py-2.5 rounded-md border bg-background text-foreground placeholder:text-placeholder text-sm focus:ring-[3px] transition-all outline-none resize-none ${
                      fieldErrors.healthNeeds?.[0]
                        ? 'border-destructive focus:border-destructive focus:ring-destructive/20'
                        : 'border-border-strong focus:border-ring focus:ring-ring/20'
                    }`}
                  />
                  {fieldErrors.healthNeeds?.[0] && (
                    <p id="cta-health-needs-error" role="alert" className="mt-1 text-xs text-destructive">
                      {fieldErrors.healthNeeds[0]}
                    </p>
                  )}
                </div>

                <div className="pt-2">
                  <Button
                    type="submit"
                    size="xl"
                    disabled={isPending}
                    className="w-full bg-primary hover:bg-primary-hover text-on-primary shadow-glow-cobalt cursor-pointer"
                  >
                    {isPending ? (
                      <span>Đang gửi thông tin...</span>
                    ) : (
                      <>
                        <span>Đăng ký tư vấn miễn phí</span>
                        <ArrowRight className="size-4" strokeWidth={2} aria-hidden="true" />
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
