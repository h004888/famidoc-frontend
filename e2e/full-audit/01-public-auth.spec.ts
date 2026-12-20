import { expect, test } from '@playwright/test';
import {
  attachErrorCollector,
  captureErrorWithRedBox,
  DOCTOR_ORIGIN,
  FACILITY_ORIGIN,
  FAMILY_ORIGIN,
  ADMIN_ORIGIN,
  verifyRouteHealthy,
} from './_audit-helpers';

test.describe('Full Audit Cổng 1: Public & Auth', () => {
  test('Quét toàn bộ trang Public, nút CTA, chi tiết gói/bác sĩ/CSYT/blog và bộ lọc', async ({
    page,
  }) => {
    const collector = attachErrorCollector(page);

    const staticPublicRoutes = [
      { path: '/', slug: 'home' },
      { path: '/packages', slug: 'packages' },
      { path: '/doctors', slug: 'doctors' },
      { path: '/doctors/matching', slug: 'doctors-matching' },
      { path: '/facilities', slug: 'facilities' },
      { path: '/blog', slug: 'blog' },
      { path: '/contact', slug: 'contact' },
      { path: '/privacy', slug: 'privacy' },
      { path: '/terms', slug: 'terms' },
      { path: '/onboarding', slug: 'onboarding' },
      { path: '/403', slug: '403' },
      { path: '/booking', slug: 'booking', allowRedirectToLogin: true },
      { path: '/booking/payment', slug: 'booking-payment', allowRedirectToLogin: true },
      { path: '/booking/sign', slug: 'booking-sign', allowRedirectToLogin: true },
      { path: '/booking/status', slug: 'booking-status', allowRedirectToLogin: true },
      { path: '/booking/tracking', slug: 'booking-tracking', allowRedirectToLogin: true },
    ];

    for (const r of staticPublicRoutes) {
      await verifyRouteHealthy(page, collector, '01-public-auth', `${FAMILY_ORIGIN}${r.path}`, r.slug, {
        allowRedirectToLogin: r.allowRedirectToLogin,
      });
    }

    // Dynamic detail pages: /packages/[id], /doctors/[id], /facilities/[id], /blog/[slug]
    await page.goto(`${FAMILY_ORIGIN}/packages`, { waitUntil: 'networkidle' });
    const pkgLink = page.locator('a[href^="/packages/"]').first();
    if ((await pkgLink.count()) > 0) {
      const href = await pkgLink.getAttribute('href');
      if (href) {
        await verifyRouteHealthy(page, collector, '01-public-auth', `${FAMILY_ORIGIN}${href}`, 'package-detail');
      }
    }

    await page.goto(`${FAMILY_ORIGIN}/doctors`, { waitUntil: 'networkidle' });
    const docLink = page.locator('a[href^="/doctors/"]').first();
    if ((await docLink.count()) > 0) {
      const href = await docLink.getAttribute('href');
      if (href && !href.includes('/matching')) {
        await verifyRouteHealthy(page, collector, '01-public-auth', `${FAMILY_ORIGIN}${href}`, 'doctor-detail');
      }
    }

    await page.goto(`${FAMILY_ORIGIN}/facilities`, { waitUntil: 'networkidle' });
    const facLink = page.locator('a[href^="/facilities/"]').first();
    if ((await facLink.count()) > 0) {
      const href = await facLink.getAttribute('href');
      if (href) {
        await verifyRouteHealthy(page, collector, '01-public-auth', `${FAMILY_ORIGIN}${href}`, 'facility-detail');
      }
    }

    await page.goto(`${FAMILY_ORIGIN}/blog`, { waitUntil: 'networkidle' });
    const blogLink = page.locator('a[href^="/blog/"]').first();
    if ((await blogLink.count()) > 0) {
      const href = await blogLink.getAttribute('href');
      if (href) {
        await verifyRouteHealthy(page, collector, '01-public-auth', `${FAMILY_ORIGIN}${href}`, 'blog-detail');
      }
    }
  });

  test('Quét toàn bộ trang Auth trên các cổng + kiểm tra validate form & stub OTP/OAuth', async ({
    page,
  }) => {
    const collector = attachErrorCollector(page);

    const authRoutes = [
      { url: `${FAMILY_ORIGIN}/login`, slug: 'login' },
      { url: `${FAMILY_ORIGIN}/register`, slug: 'register' },
      { url: `${FAMILY_ORIGIN}/forgot-password`, slug: 'forgot-password' },
      { url: `${FAMILY_ORIGIN}/verify-otp`, slug: 'verify-otp' },
      { url: `${FAMILY_ORIGIN}/change-password`, slug: 'change-password', allowRedirectToLogin: true },
      { url: `${FAMILY_ORIGIN}/family/login`, slug: 'family-login' },
      { url: `${FAMILY_ORIGIN}/family/register`, slug: 'family-register' },
      { url: `${DOCTOR_ORIGIN}/doctor/login`, slug: 'doctor-login' },
      { url: `${DOCTOR_ORIGIN}/doctor/register`, slug: 'doctor-register' },
      { url: `${FACILITY_ORIGIN}/facility/login`, slug: 'facility-login' },
      { url: `${ADMIN_ORIGIN}/admin/login`, slug: 'admin-login' },
    ];

    for (const r of authRoutes) {
      await verifyRouteHealthy(page, collector, '01-public-auth', r.url, r.slug, {
        allowRedirectToLogin: r.allowRedirectToLogin,
      });
    }

    // Test /login validation when submitting empty form
    await page.goto(`${FAMILY_ORIGIN}/family/login`, { waitUntil: 'networkidle' });
    const submitBtn = page.getByRole('button', { name: /Đăng nhập/i }).first();
    if ((await submitBtn.count()) > 0) {
      await submitBtn.click();
      await page.waitForTimeout(300);
      if (collector.pageErrors.length > 0 || collector.serverErrors.length > 0) {
        await captureErrorWithRedBox(
          page,
          '01-public-auth',
          'ERR-family-login-submit.png',
          'LOI submit form login',
          submitBtn,
        );
        throw new Error('Login empty submit crashed');
      }
    }

    // Stub Google OAuth callback route to verify graceful handling without real Google token
    await page.route('**/api/v1/auth/google**', (route) =>
      route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, message: 'Stubbed OAuth error' }),
      }),
    );
    await verifyRouteHealthy(
      page,
      collector,
      '01-public-auth',
      `${FAMILY_ORIGIN}/auth/google/callback?error=access_denied`,
      'google-callback-stub',
      { allowRedirectToLogin: true },
    );
    expect(collector.pageErrors).toHaveLength(0);
  });
});
