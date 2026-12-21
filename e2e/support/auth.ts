import { expect, type Page } from '@playwright/test';
import { ROUTES } from './app';

export const ADMIN = {
  email: process.env.E2E_EMAIL ?? 'admin@example.com',
  password: process.env.E2E_PASSWORD ?? 'admin123'
};

export const TOGGLE_SHORTCUT = process.platform === 'darwin' ? 'Meta+k' : 'Control+k';

/**
 * Signs in through the real form and waits for the dashboard.
 *
 * Values are asserted after filling because React hydration on a slow browser
 * can otherwise reset the uncontrolled inputs before submit, which shows up as
 * a misleading "invalid credentials" failure.
 */
export async function signIn(page: Page, email = ADMIN.email, password = ADMIN.password) {
  await page.goto(ROUTES.signIn);
  await page.waitForLoadState('networkidle');
  const emailInput = page.getByLabel('Email');
  const passwordInput = page.getByLabel('Password');
  await emailInput.fill(email);
  await passwordInput.fill(password);
  await expect(emailInput).toHaveValue(email);
  await expect(passwordInput).toHaveValue(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect.poll(() => page.url(), { timeout: 60_000 }).toContain(ROUTES.dashboardPrefix);
}
