import { expect, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

export const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:4000';
export const FAMILY_ORIGIN = process.env.E2E_FAMILY_ORIGIN || 'http://localhost:3000';
export const DOCTOR_ORIGIN = process.env.E2E_DOCTOR_ORIGIN || 'http://bacsi.localhost:3000';
export const FACILITY_ORIGIN = process.env.E2E_FACILITY_ORIGIN || 'http://csyt.localhost:3000';
export const ADMIN_ORIGIN = process.env.E2E_ADMIN_ORIGIN || 'http://admin.localhost:3000';

export const PASSWORD = process.env.E2E_PASSWORD || 'Famidoc@123';
export const FAMILY_EMAIL = process.env.E2E_FAMILY_EMAIL || 'hungpxhe186353@gmail.com';
export const DOCTOR_EMAIL = process.env.E2E_DOCTOR_EMAIL || 'doctor_7@famidoc.vn';
export const FACILITY_EMAIL = process.env.E2E_FACILITY_EMAIL || 'facility_1@famidoc.vn';
export const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@demo.famidoc.invalid';

export type PortalRole = 'FAMILY_REP' | 'DOCTOR' | 'HEALTHCARE_FACILITY' | 'ADMIN';

export async function loginAs(
  page: Page,
  origin: string,
  email: string,
  role: PortalRole,
): Promise<string> {
  const loginRes = await page.request.post(`${API_BASE}/api/v1/auth/login`, {
    data: { email, password: PASSWORD },
  });
  expect(loginRes.ok(), `Login failed for ${email}: ${loginRes.status()}`).toBeTruthy();
  const json = await loginRes.json();
  const payload = json?.data ?? json;
  const token: string = payload?.accessToken ?? payload?.token ?? '';
  const user = payload?.user ?? { id: `e2e-${role.toLowerCase()}`, email, role };
  const cookieDomain = new URL(origin).hostname;

  await page.context().addCookies([
    { name: 'famidoc_role', value: role, domain: cookieDomain, path: '/' },
    { name: 'famidoc_token', value: token, domain: cookieDomain, path: '/' },
    {
      name: 'famidoc_user',
      value: encodeURIComponent(JSON.stringify(user)),
      domain: cookieDomain,
      path: '/',
    },
  ]);

  await page.addInitScript(
    ({ r, t, u }) => {
      window.localStorage.setItem('famidoc_role', r);
      window.localStorage.setItem('famidoc_token', t);
      window.localStorage.setItem('famidoc_user', JSON.stringify(u));
    },
    { r: role, t: token, u: user },
  );

  return token;
}

export interface RouteErrorCollector {
  pageErrors: string[];
  consoleErrors: string[];
  serverErrors: string[];
  reset: () => void;
}

export function attachErrorCollector(page: Page): RouteErrorCollector {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const serverErrors: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(String(err?.message || err));
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (!text.includes('favicon') && !text.includes('ResizeObserver')) {
        consoleErrors.push(text);
      }
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  return {
    pageErrors,
    consoleErrors,
    serverErrors,
    reset: () => {
      pageErrors.length = 0;
      consoleErrors.length = 0;
      serverErrors.length = 0;
    },
  };
}

export async function captureErrorWithRedBox(
  page: Page,
  portalDir: string,
  fileName: string,
  label: string,
  targetLocator?: Locator,
) {
  const dir = path.resolve(process.cwd(), 'e2e/screenshots/full-audit', portalDir);
  fs.mkdirSync(dir, { recursive: true });

  let boxRect = { x: 12, y: 12, width: 1240, height: 80 };
  if (targetLocator && (await targetLocator.count()) > 0) {
    const b = await targetLocator.first().boundingBox().catch(() => null);
    if (b && b.width > 0 && b.height > 0) {
      boxRect = b;
    }
  }

  const cleanLabel = label.replace(/\x1b\[[0-9;]*m/g, '');
  await page.evaluate(
    ({ r, text }) => {
      document.getElementById('e2e-audit-red-overlay')?.remove();
      const root = document.createElement('div');
      root.id = 'e2e-audit-red-overlay';
      root.style.position = 'fixed';
      root.style.inset = '0';
      root.style.pointerEvents = 'none';
      root.style.zIndex = '999999';

      const box = document.createElement('div');
      box.style.position = 'fixed';
      box.style.left = `${Math.max(0, r.x - 4)}px`;
      box.style.top = `${Math.max(0, r.y - 4)}px`;
      box.style.width = `${r.width + 8}px`;
      box.style.height = `${r.height + 8}px`;
      box.style.border = '3px solid #ef4444';
      box.style.borderRadius = '8px';
      root.appendChild(box);

      const tag = document.createElement('div');
      tag.textContent = text;
      tag.style.position = 'fixed';
      tag.style.left = `${Math.max(0, r.x - 4)}px`;
      tag.style.top = `${Math.max(4, r.y - 24)}px`;
      tag.style.background = '#ef4444';
      tag.style.color = '#ffffff';
      tag.style.fontSize = '11px';
      tag.style.fontWeight = '700';
      tag.style.padding = '2px 8px';
      tag.style.borderRadius = '4px';
      tag.style.fontFamily = 'sans-serif';
      root.appendChild(tag);

      document.body.appendChild(root);
    },
    { r: boxRect, text: cleanLabel },
  );

  await page.screenshot({ path: path.join(dir, fileName), fullPage: false });
  await page.evaluate(() => {
    document.getElementById('e2e-audit-red-overlay')?.remove();
  });
}

export async function auditTabsOnCurrentPage(page: Page) {
  const tabs = page.getByRole('tab');
  const count = await tabs.count();
  for (let i = 0; i < Math.min(count, 8); i++) {
    const tab = tabs.nth(i);
    if (await tab.isVisible().catch(() => false)) {
      const disabled = await tab.isDisabled().catch(() => true);
      if (!disabled) {
        await tab.click({ timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(150);
      }
    }
  }
}

export async function verifyRouteHealthy(
  page: Page,
  collector: RouteErrorCollector,
  portalDir: string,
  url: string,
  slug: string,
  options?: { allowRedirectToLogin?: boolean },
) {
  collector.reset();
  const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => {});

  const status = res?.status() ?? 0;
  const bodyText = (await page.locator('body').innerText().catch(() => '')).trim();
  const hasNextError =
    bodyText.includes('Application error:') ||
    bodyText.includes('Unhandled Runtime Error') ||
    bodyText.includes('This page could not be found');

  if (options?.allowRedirectToLogin && page.url().includes('/login')) {
    return;
  }

  const failures: string[] = [];
  if (status >= 500 || status === 404) failures.push(`HTTP ${status}`);
  if (hasNextError) failures.push('Next.js error/404 page');
  if (collector.pageErrors.length > 0) failures.push(`pageerror: ${collector.pageErrors[0]}`);
  if (collector.serverErrors.length > 0) failures.push(`5xx: ${collector.serverErrors[0]}`);
  if (bodyText.length === 0) failures.push('Empty body');

  if (failures.length > 0) {
    const errEl = page.locator('[role="alert"], main, body').first();
    await captureErrorWithRedBox(
      page,
      portalDir,
      `ERR-${slug}.png`,
      `LOI ${slug}: ${failures.join(' | ').slice(0, 70)}`,
      errEl,
    );
    throw new Error(`Route ${url} failed: ${failures.join(' | ')}`);
  }

  await auditTabsOnCurrentPage(page);

  if (collector.pageErrors.length > 0 || collector.serverErrors.length > 0) {
    const msg = [...collector.pageErrors, ...collector.serverErrors].join(' | ');
    await captureErrorWithRedBox(
      page,
      portalDir,
      `ERR-${slug}-tab.png`,
      `LOI TAB ${slug}: ${msg.slice(0, 70)}`,
      page.locator('main, body').first(),
    );
    throw new Error(`Route ${url} tab interaction failed: ${msg}`);
  }

  const okDir = path.resolve(process.cwd(), 'e2e/screenshots/full-audit', portalDir);
  fs.mkdirSync(okDir, { recursive: true });
  await page.screenshot({ path: path.join(okDir, `OK-${slug}.png`), fullPage: false });
}
