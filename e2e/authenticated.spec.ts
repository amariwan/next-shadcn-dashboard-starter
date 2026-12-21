import { z } from 'zod';
import { expect, test, type Page } from '@playwright/test';

const ADMIN = {
  email: process.env.E2E_EMAIL ?? 'admin@example.com',
  password: process.env.E2E_PASSWORD ?? 'admin123'
};

const TOGGLE_SHORTCUT = process.platform === 'darwin' ? 'Meta+k' : 'Control+k';

async function signIn(page: Page, email = ADMIN.email, password = ADMIN.password) {
  await page.goto('/auth/sign-in');
  await page.waitForLoadState('networkidle');
  const emailInput = page.getByLabel('Email');
  const passwordInput = page.getByLabel('Password');
  await emailInput.fill(email);
  await passwordInput.fill(password);
  await expect(emailInput).toHaveValue(email);
  await expect(passwordInput).toHaveValue(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect.poll(() => page.url(), { timeout: 60_000 }).toContain('/dashboard/');
}

test.describe('authentication', () => {
  test('protected route redirects unauthenticated visitors to sign-in', async ({ page }) => {
    await page.goto('/dashboard/overview');
    await expect(page).toHaveURL(/\/auth\/sign-in/);
  });

  test('invalid credentials are rejected', async ({ page }) => {
    await page.goto('/auth/sign-in');
    await page.getByLabel('Email').fill(ADMIN.email);
    await page.getByLabel('Password').fill('not-the-password');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByText(/invalid/i).first()).toBeVisible();
    await expect(page).toHaveURL(/\/auth\/sign-in/);
  });

  test('seeded admin signs in and reaches the dashboard', async ({ page }) => {
    await signIn(page);
    await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible();
  });

  test('seeded admin can sign out', async ({ page }) => {
    await signIn(page);
    // The footer trigger sits at the viewport edge in some browsers, so
    // activate it with the keyboard instead of a coordinate click.
    const userMenu = page.locator('[data-sidebar="footer"] button').last();
    await userMenu.focus();
    await userMenu.press('Enter');
    await page.getByRole('button', { name: /log ?out|sign ?out/i }).click();
    await expect
      .poll(
        async () =>
          (await page.context().cookies()).some((cookie) => cookie.name.includes('session-token')),
        { timeout: 15_000 }
      )
      .toBe(false);
    await page.goto('/dashboard/overview');
    await expect(page).toHaveURL(/\/auth\/sign-in/);
  });
});

test.describe('authorization', () => {
  test('unauthenticated API requests are rejected with 401', async ({ request }) => {
    for (const endpoint of ['/api/organizations', '/api/audit-logs', '/api/dashboard/metrics']) {
      const response = await request.get(endpoint);
      expect(response.status(), endpoint).toBe(401);
    }
  });

  test('authenticated admin can read protected APIs', async ({ page }) => {
    await signIn(page);
    const organizations = await page.request.get('/api/organizations');
    expect(organizations.status()).toBe(200);
    const metrics = await page.request.get('/api/dashboard/metrics');
    expect(metrics.status()).toBe(200);
  });

  test('admin can reach the audit log route', async ({ page }) => {
    await signIn(page);
    await page.goto('/dashboard/audit-log');
    await expect(page).toHaveURL(/\/dashboard\/audit-log/);
    await expect(page.getByRole('heading').first()).toBeVisible();
  });
});

test.describe('critical workflows', () => {
  test('user directory renders its data table', async ({ page }) => {
    await signIn(page);
    await page.goto('/dashboard/users');
    await expect(page.getByRole('table')).toBeVisible();
  });

  test('command palette navigates between dashboard sections', async ({ page }) => {
    await signIn(page);
    await page.keyboard.press(TOGGLE_SHORTCUT);
    const search = page.locator('input[placeholder]').first();
    await expect(search).toBeVisible();
    await search.fill('Users');
    await page.getByText('Go to Users').click();
    await expect(page).toHaveURL(/\/dashboard\/users/);
  });
});

test.describe('security regression', () => {
  test('a member of one tenant cannot read another tenant organization', async ({
    page,
    browser
  }) => {
    await signIn(page);
    const created = await page.request.post('/api/organizations', {
      data: { name: 'security-check' }
    });
    expect(created.status()).toBe(201);
    const createdBody: unknown = await created.json();
    const organization = z
      .object({ organization: z.object({ id: z.string() }) })
      .parse(createdBody).organization;

    const otherContext = await browser.newContext();
    const otherPage = await otherContext.newPage();
    await otherPage.bringToFront();

    // Create the second tenant through the real sign-up flow so the test does
    // not depend on any pre-seeded account or password.
    await otherPage.goto('/auth/sign-up');
    await otherPage.locator('#name').fill('Second Tenant');
    await otherPage.locator('#email').fill(`second-${Date.now()}@example.com`);
    await otherPage.locator('#password').fill('admin123');
    await otherPage.locator('#confirmPassword').fill('admin123');
    await otherPage.getByRole('button', { name: /sign ?up/i }).click();
    await expect.poll(() => otherPage.url(), { timeout: 60_000 }).toContain('/dashboard/');

    const crossTenant = await otherPage.request.get(`/api/organizations/${organization.id}`);
    expect([403, 404]).toContain(crossTenant.status());
    await otherContext.close();
  });

  test('invalid input is rejected with 400, not a server error', async ({ page }) => {
    await signIn(page);
    const emptyName = await page.request.post('/api/organizations', { data: { name: '' } });
    expect(emptyName.status()).toBe(400);

    const malformed = await page.request.post('/api/organizations', {
      headers: { 'content-type': 'application/json' },
      data: '{'
    });
    expect(malformed.status()).toBe(400);
  });

  test('a tampered session cookie is rejected', async ({ browser }) => {
    const context = await browser.newContext({
      extraHTTPHeaders: { cookie: 'authjs.session-token=tampered-value' }
    });
    const response = await context.request.get('/api/organizations');
    expect(response.status()).toBe(401);
    await context.close();
  });

  test('API errors do not expose internals or password hashes', async ({ page }) => {
    const anonymous = await page.request.get('/api/organizations');
    expect(anonymous.status()).toBe(401);
    const anonymousBody: unknown = await anonymous.json();
    expect(anonymousBody).toEqual({ error: 'Unauthorized' });

    await signIn(page);
    const users = await page.request.get('/api/users');
    expect(users.status()).toBe(200);
    const usersBody: unknown = await users.json();
    expect(JSON.stringify(usersBody)).not.toMatch(/password|stack|ECONNREFUSED/i);
  });

  test('untrusted search input is handled literally', async ({ page }) => {
    await signIn(page);
    const response = await page.request.get('/api/audit-logs?search=%27%20OR%201%3D1--');
    expect(response.status()).toBe(200);
    const body: unknown = await response.json();
    expect(body).toHaveProperty('logs');
  });
});

test.describe('request forgery and redirect safety', () => {
  test('does not honour an external callback URL', async ({ page }) => {
    await page.goto('/auth/sign-in?callbackUrl=https%3A%2F%2Fevil.example%2Fsteal');
    await page.getByLabel('Email').fill(ADMIN.email);
    await page.getByLabel('Password').fill(ADMIN.password);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect.poll(() => page.url(), { timeout: 60_000 }).toContain('/dashboard/');
    expect(page.url()).not.toContain('evil.example');
  });

  test('the session cookie is httpOnly and same-site', async ({ page }) => {
    await signIn(page);
    const sessionCookie = (await page.context().cookies()).find((cookie) =>
      cookie.name.includes('session-token')
    );
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie?.httpOnly).toBe(true);
    expect(['Lax', 'Strict']).toContain(sessionCookie?.sameSite);
  });
});
