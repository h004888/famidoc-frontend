import { expect, test } from '@playwright/test';
import {
  attachErrorCollector,
  DOCTOR_EMAIL,
  DOCTOR_ORIGIN,
  loginAs,
  verifyRouteHealthy,
} from './_audit-helpers';

test.describe('Full Audit Cổng 3: Doctor', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, DOCTOR_ORIGIN, DOCTOR_EMAIL, 'DOCTOR');
  });

  test('Quét toàn bộ các trang tĩnh và trang chi tiết của cổng Doctor', async ({ page }) => {
    test.setTimeout(120_000);
    const collector = attachErrorCollector(page);

    const staticRoutes = [
      { path: '/doctor', slug: 'doctor-dashboard' },
      { path: '/doctor/verification', slug: 'doctor-verification' },
      { path: '/doctor/profile', slug: 'doctor-profile' },
      { path: '/doctor/credentials', slug: 'doctor-credentials' },
      { path: '/doctor/timetable', slug: 'doctor-timetable' },
      { path: '/doctor/timetable/manual-schedule', slug: 'doctor-manual-schedule' },
      { path: '/doctor/encounters', slug: 'doctor-encounters' },
      { path: '/doctor/telemedicine', slug: 'doctor-telemedicine' },
      { path: '/doctor/families', slug: 'doctor-families' },
      { path: '/doctor/contracts', slug: 'doctor-contracts' },
      { path: '/doctor/complaints', slug: 'doctor-complaints' },
      { path: '/doctor/complaints/new', slug: 'doctor-complaints-new' },
      { path: '/doctor/messages', slug: 'doctor-messages' },
    ];

    for (const r of staticRoutes) {
      await verifyRouteHealthy(page, collector, '03-doctor', `${DOCTOR_ORIGIN}${r.path}`, r.slug);
    }

    // Dynamic routes: /doctor/families/[contractId] -> /members/[memberId]
    await page.goto(`${DOCTOR_ORIGIN}/doctor/families`, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    const famLink = page.locator('a[href^="/doctor/families/"]').first();
    if ((await famLink.count()) > 0) {
      const famHref = await famLink.getAttribute('href');
      if (famHref) {
        await verifyRouteHealthy(page, collector, '03-doctor', `${DOCTOR_ORIGIN}${famHref}`, 'doctor-family-detail');
        const memLink = page.locator('a[href*="/members/"]').first();
        if ((await memLink.count()) > 0) {
          const memHref = await memLink.getAttribute('href');
          if (memHref) {
            await verifyRouteHealthy(page, collector, '03-doctor', `${DOCTOR_ORIGIN}${memHref}`, 'doctor-member-ehr');
          }
        }
      }
    }

    // Dynamic routes: /doctor/contracts/[id] & /review
    await page.goto(`${DOCTOR_ORIGIN}/doctor/contracts`, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    const ctrLink = page.locator('a[href^="/doctor/contracts/"]').first();
    if ((await ctrLink.count()) > 0) {
      const ctrHref = await ctrLink.getAttribute('href');
      if (ctrHref) {
        await verifyRouteHealthy(page, collector, '03-doctor', `${DOCTOR_ORIGIN}${ctrHref}`, 'doctor-contract-detail');
      }
    }

    // Dynamic routes: /doctor/complaints/[id]
    await page.goto(`${DOCTOR_ORIGIN}/doctor/complaints`, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    const cmpLink = page.locator('a[href^="/doctor/complaints/"]').first();
    if ((await cmpLink.count()) > 0) {
      const cmpHref = await cmpLink.getAttribute('href');
      if (cmpHref && !cmpHref.endsWith('/new')) {
        await verifyRouteHealthy(page, collector, '03-doctor', `${DOCTOR_ORIGIN}${cmpHref}`, 'doctor-complaint-detail');
      }
    }

    // Dynamic routes: /doctor/encounters/[id]/wrap-up, /doctor/timetable/[id]/reschedule, /doctor/contracts/[id]/review
    await verifyRouteHealthy(
      page,
      collector,
      '03-doctor',
      `${DOCTOR_ORIGIN}/doctor/encounters/f553cab3-88e5-40fe-b18f-10c640b3fad9/wrap-up`,
      'doctor-encounter-wrapup',
    );
    await verifyRouteHealthy(
      page,
      collector,
      '03-doctor',
      `${DOCTOR_ORIGIN}/doctor/timetable/f553cab3-88e5-40fe-b18f-10c640b3fad9/reschedule`,
      'doctor-timetable-reschedule',
    );
    await verifyRouteHealthy(
      page,
      collector,
      '03-doctor',
      `${DOCTOR_ORIGIN}/doctor/contracts/13221a20-669d-4ba9-af33-82e086a10c68/review`,
      'doctor-contract-review',
    );
  });

  test('Kiểm tra tương tác Doctor: Dashboard không còn Workspace/ACTIVE, EHR ẩn mã FMD-', async ({
    page,
  }) => {
    const collector = attachErrorCollector(page);
    await page.goto(`${DOCTOR_ORIGIN}/doctor`, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    await expect(page.locator('text=/Mở Workspace Ca khám/i')).toHaveCount(0);
    await expect(page.locator('text=/ĐANG DIỄN RA \\(ACTIVE\\)/i')).toHaveCount(0);

    await page.goto(
      `${DOCTOR_ORIGIN}/doctor/families/13221a20-669d-4ba9-af33-82e086a10c68/members/0433b7ea-aba4-4dd2-8e02-7dd92b7e8783`,
      { waitUntil: 'domcontentloaded' },
    );
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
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
