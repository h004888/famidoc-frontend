import { expect, test } from '@playwright/test';
import {
  attachErrorCollector,
  FACILITY_EMAIL,
  FACILITY_ORIGIN,
  loginAs,
  verifyRouteHealthy,
} from './_audit-helpers';

test.describe('Full Audit Cổng 4: Healthcare Facility', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, FACILITY_ORIGIN, FACILITY_EMAIL, 'HEALTHCARE_FACILITY');
  });

  test('Quét toàn bộ các trang tĩnh và trang chi tiết của cổng Healthcare Facility', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const collector = attachErrorCollector(page);

    const staticRoutes = [
      { path: '/facility', slug: 'facility-dashboard' },
      { path: '/facility/legal-profile', slug: 'facility-legal-profile' },
      { path: '/facility/staff', slug: 'facility-staff' },
      { path: '/facility/doctors', slug: 'facility-doctors' },
      { path: '/facility/schedules', slug: 'facility-schedules' },
      { path: '/facility/coordination', slug: 'facility-coordination' },
      { path: '/facility/contracts', slug: 'facility-contracts' },
      { path: '/facility/encounters', slug: 'facility-encounters' },
      { path: '/facility/revenue', slug: 'facility-revenue' },
      { path: '/facility/complaints', slug: 'facility-complaints' },
      { path: '/facility/support', slug: 'facility-support' },
    ];

    for (const r of staticRoutes) {
      await verifyRouteHealthy(page, collector, '04-facility', `${FACILITY_ORIGIN}${r.path}`, r.slug);
    }

    // Dynamic routes: /facility/doctors/[id]
    await page.goto(`${FACILITY_ORIGIN}/facility/doctors`, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => {});
    const docLink = page.locator('a[href^="/facility/doctors/"]').first();
    if ((await docLink.count()) > 0) {
      const href = await docLink.getAttribute('href');
      if (href) {
        await verifyRouteHealthy(page, collector, '04-facility', `${FACILITY_ORIGIN}${href}`, 'facility-doctor-detail');
      }
    }

    // Dynamic routes: /facility/contracts/[id] & /assign
    await page.goto(`${FACILITY_ORIGIN}/facility/contracts`, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => {});
    const ctrLink = page.locator('a[href^="/facility/contracts/"]').first();
    if ((await ctrLink.count()) > 0) {
      const href = await ctrLink.getAttribute('href');
      if (href) {
        await verifyRouteHealthy(page, collector, '04-facility', `${FACILITY_ORIGIN}${href}`, 'facility-contract-detail');
      }
    }

    // Dynamic routes: /facility/encounters/[id], /contracts/[id]/assign, /coordination/[id], /complaints/[id]
    await verifyRouteHealthy(
      page,
      collector,
      '04-facility',
      `${FACILITY_ORIGIN}/facility/encounters/e424d021-cae5-4646-bdfc-4f2793f7cea8`,
      'facility-encounter-detail',
    );
    await verifyRouteHealthy(
      page,
      collector,
      '04-facility',
      `${FACILITY_ORIGIN}/facility/contracts/13221a20-669d-4ba9-af33-82e086a10c68/assign`,
      'facility-contract-assign',
    );
    await verifyRouteHealthy(
      page,
      collector,
      '04-facility',
      `${FACILITY_ORIGIN}/facility/coordination/13221a20-669d-4ba9-af33-82e086a10c68`,
      'facility-coordination-detail',
    );
    await verifyRouteHealthy(
      page,
      collector,
      '04-facility',
      `${FACILITY_ORIGIN}/facility/complaints/f4be5f8a-33ba-455d-b87f-dc0f029e46f8`,
      'facility-complaint-detail',
    );
  });

  test('Kiểm tra tương tác CSYT: Encounter detail & EHR thành viên (ẩn mã FMD-)', async ({
    page,
  }) => {
    const collector = attachErrorCollector(page);
    await page.goto(
      `${FACILITY_ORIGIN}/facility/families/13221a20-669d-4ba9-af33-82e086a10c68/members/0433b7ea-aba4-4dd2-8e02-7dd92b7e8783`,
      { waitUntil: 'domcontentloaded' },
    );
    await page.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => {});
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
