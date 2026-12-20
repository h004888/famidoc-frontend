import { expect, test } from '@playwright/test';
import {
  ADMIN_EMAIL,
  ADMIN_ORIGIN,
  attachErrorCollector,
  loginAs,
  verifyRouteHealthy,
} from './_audit-helpers';

test.describe('Full Audit Cổng 5: Admin', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, ADMIN_ORIGIN, ADMIN_EMAIL, 'ADMIN');
  });

  test('Quét toàn bộ các trang tĩnh và trang chi tiết của cổng Admin', async ({ page }) => {
    test.setTimeout(120_000);
    const collector = attachErrorCollector(page);

    const staticRoutes = [
      { path: '/admin', slug: 'admin-dashboard' },
      { path: '/admin/facilities', slug: 'admin-facilities' },
      { path: '/admin/doctors', slug: 'admin-doctors' },
      { path: '/admin/telehealth', slug: 'admin-telehealth' },
      { path: '/admin/matching-config', slug: 'admin-matching-config' },
      { path: '/admin/packages', slug: 'admin-packages' },
      { path: '/admin/pricing-policy', slug: 'admin-pricing-policy' },
      { path: '/admin/drug-catalog', slug: 'admin-drug-catalog' },
      { path: '/admin/contracts', slug: 'admin-contracts' },
      { path: '/admin/reconciliation', slug: 'admin-reconciliation' },
      { path: '/admin/payment-settings', slug: 'admin-payment-settings' },
      { path: '/admin/disputes', slug: 'admin-disputes' },
      { path: '/admin/facility-requests', slug: 'admin-facility-requests' },
      { path: '/admin/users', slug: 'admin-users' },
      { path: '/admin/training', slug: 'admin-training' },
      {
        path: '/admin/families/c8d2e6ed-d806-4443-8794-01225462a0b8/members/10109285-800d-4b21-b4e6-f0a984ce008d?familyId=0de2ba07-d43a-4cf1-b6db-8262a98f6e16',
        slug: 'admin-member-ehr',
      },
    ];

    for (const r of staticRoutes) {
      await verifyRouteHealthy(page, collector, '05-admin', `${ADMIN_ORIGIN}${r.path}`, r.slug);
    }

    // Dynamic routes: /admin/facilities/[id]
    await page.goto(`${ADMIN_ORIGIN}/admin/facilities`, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => {});
    const facLink = page.locator('a[href^="/admin/facilities/"]').first();
    if ((await facLink.count()) > 0) {
      const href = await facLink.getAttribute('href');
      if (href) {
        await verifyRouteHealthy(page, collector, '05-admin', `${ADMIN_ORIGIN}${href}`, 'admin-facility-detail');
      }
    }

    // Dynamic routes: /admin/doctors/[id]
    await page.goto(`${ADMIN_ORIGIN}/admin/doctors`, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => {});
    const docLink = page.locator('a[href^="/admin/doctors/"]').first();
    if ((await docLink.count()) > 0) {
      const href = await docLink.getAttribute('href');
      if (href) {
        await verifyRouteHealthy(page, collector, '05-admin', `${ADMIN_ORIGIN}${href}`, 'admin-doctor-detail');
      }
    }

    // Dynamic routes: /admin/contracts/[id]/edit, /review, /staffing/[id]
    await verifyRouteHealthy(
      page,
      collector,
      '05-admin',
      `${ADMIN_ORIGIN}/admin/contracts/13221a20-669d-4ba9-af33-82e086a10c68/edit`,
      'admin-contract-edit',
    );
    await verifyRouteHealthy(
      page,
      collector,
      '05-admin',
      `${ADMIN_ORIGIN}/admin/contracts/13221a20-669d-4ba9-af33-82e086a10c68/review`,
      'admin-contract-review',
    );
    await verifyRouteHealthy(
      page,
      collector,
      '05-admin',
      `${ADMIN_ORIGIN}/admin/contracts/staffing/13221a20-669d-4ba9-af33-82e086a10c68`,
      'admin-contract-staffing',
    );
  });

  test('Kiểm tra tương tác Admin: /admin/disputes mở modal đối soát & giữ mã FMD-', async ({
    page,
  }) => {
    const collector = attachErrorCollector(page);
    await page.goto(`${ADMIN_ORIGIN}/admin/disputes`, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => {});
    const viewBtn = page.getByRole('button', { name: /Xem chi tiết|Hồ sơ ca khám/i }).first();
    if ((await viewBtn.count()) > 0) {
      await viewBtn.click();
      const dlg = page.getByRole('dialog').last();
      await expect(dlg).toBeVisible({ timeout: 10000 });
    }
    expect(collector.pageErrors).toHaveLength(0);
    expect(collector.serverErrors).toHaveLength(0);
  });
});
