import { expect, test } from '@playwright/test';
import {
  attachErrorCollector,
  FAMILY_EMAIL,
  FAMILY_ORIGIN,
  loginAs,
  verifyRouteHealthy,
} from './_audit-helpers';

test.describe('Full Audit Cổng 2: Family', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, FAMILY_ORIGIN, FAMILY_EMAIL, 'FAMILY_REP');
  });

  test('Quét toàn bộ các trang tĩnh và trang chi tiết của cổng Family', async ({ page }) => {
    test.setTimeout(120_000);
    const collector = attachErrorCollector(page);

    const staticRoutes = [
      { path: '/family', slug: 'family-dashboard' },
      { path: '/family/appointments', slug: 'family-appointments' },
      { path: '/family/appointments/book-video', slug: 'family-book-video' },
      { path: '/family/billing', slug: 'family-billing' },
      { path: '/family/feedback', slug: 'family-feedback' },
      { path: '/family/feedback/complaints/new', slug: 'family-complaints-new' },
      { path: '/family/medical-book', slug: 'family-medical-book' },
      { path: '/family/members', slug: 'family-members' },
      { path: '/family/messages', slug: 'family-messages' },
      { path: '/family/subscription', slug: 'family-subscription' },
      { path: '/family/subscription/new', slug: 'family-subscription-new' },
      { path: '/family/subscription/contract', slug: 'family-subscription-contract' },
      { path: '/family/subscription/tracking', slug: 'family-subscription-tracking' },
      { path: '/family/subscription/payment-error', slug: 'family-subscription-payment-error' },
      { path: '/family/telemedicine', slug: 'family-telemedicine' },
      { path: '/notifications', slug: 'family-notifications' },
      { path: '/settings', slug: 'family-settings' },
    ];

    for (const r of staticRoutes) {
      await verifyRouteHealthy(page, collector, '02-family', `${FAMILY_ORIGIN}${r.path}`, r.slug);
    }

    // Dynamic routes: /family/members/[id]
    await page.goto(`${FAMILY_ORIGIN}/family/members`, { waitUntil: 'networkidle' });
    const memberLink = page.locator('a[href^="/family/members/"]').first();
    if ((await memberLink.count()) > 0) {
      const href = await memberLink.getAttribute('href');
      if (href) {
        await verifyRouteHealthy(page, collector, '02-family', `${FAMILY_ORIGIN}${href}`, 'family-member-detail');
      }
    }

    // Dynamic routes: /family/billing/[id]
    await page.goto(`${FAMILY_ORIGIN}/family/billing`, { waitUntil: 'networkidle' });
    const billingLink = page.locator('a[href^="/family/billing/"]').first();
    if ((await billingLink.count()) > 0) {
      const href = await billingLink.getAttribute('href');
      if (href) {
        await verifyRouteHealthy(page, collector, '02-family', `${FAMILY_ORIGIN}${href}`, 'family-billing-detail');
      }
    }

    // Dynamic routes: /family/subscription/[id]
    await page.goto(`${FAMILY_ORIGIN}/family/subscription`, { waitUntil: 'networkidle' });
    const subLink = page.locator('a[href^="/family/subscription/"]').first();
    if ((await subLink.count()) > 0) {
      const href = await subLink.getAttribute('href');
      if (
        href &&
        !href.endsWith('/new') &&
        !href.endsWith('/contract') &&
        !href.endsWith('/tracking') &&
        !href.endsWith('/payment-error')
      ) {
        await verifyRouteHealthy(page, collector, '02-family', `${FAMILY_ORIGIN}${href}`, 'family-subscription-detail');
      }
    }

    // Dynamic routes: /family/feedback/complaints/[id]
    await page.goto(`${FAMILY_ORIGIN}/family/feedback`, { waitUntil: 'networkidle' });
    const compLink = page.locator('a[href^="/family/feedback/complaints/"]').first();
    if ((await compLink.count()) > 0) {
      const href = await compLink.getAttribute('href');
      if (href && !href.endsWith('/new')) {
        await verifyRouteHealthy(page, collector, '02-family', `${FAMILY_ORIGIN}${href}`, 'family-complaint-detail');
      }
    }

    // Dynamic routes: /family/appointments/[id]/reschedule & /family/prescriptions/[id]
    await verifyRouteHealthy(
      page,
      collector,
      '02-family',
      `${FAMILY_ORIGIN}/family/appointments/e424d021-cae5-4646-bdfc-4f2793f7cea8/reschedule`,
      'family-appointment-reschedule',
    );
    await verifyRouteHealthy(
      page,
      collector,
      '02-family',
      `${FAMILY_ORIGIN}/family/prescriptions/e424d021-cae5-4646-bdfc-4f2793f7cea8`,
      'family-prescription-visit',
    );
  });

  test('Kiểm tra tương tác Sổ khám gia đình (mở node EHR, kiểm tra ẩn mã FMD-)', async ({
    page,
  }) => {
    const collector = attachErrorCollector(page);
    await page.goto(`${FAMILY_ORIGIN}/family/medical-book`, { waitUntil: 'networkidle' });
    const timeline = page.getByRole('list', { name: 'Dòng thời gian hồ sơ sức khỏe' });
    if ((await timeline.count()) > 0) {
      const node = timeline.locator('[role="button"]').first();
      if ((await node.count()) > 0) {
        await node.click();
        const modal = page.getByRole('dialog');
        await expect(modal).toBeVisible({ timeout: 10000 });
        await expect(modal.locator('text=/FMD-/i')).toHaveCount(0);
      }
    }
    expect(collector.pageErrors).toHaveLength(0);
    expect(collector.serverErrors).toHaveLength(0);
  });
});
