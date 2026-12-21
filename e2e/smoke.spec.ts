import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('public landing page', () => {
  test('renders with a meaningful document title', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/\S/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('meets WCAG 2.1 A/AA automated accessibility checks', async ({ page }) => {
    await page.goto('/');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const blocking = results.violations.filter(
      (violation) => violation.impact === 'serious' || violation.impact === 'critical'
    );
    expect(blocking, JSON.stringify(blocking.map((v) => v.id))).toEqual([]);
  });

  test('moves focus with the keyboard', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toBeVisible();
  });
});

test.describe('security headers', () => {
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'Server headers are browser-independent.'
  );

  test('production responses set baseline security headers', async ({ request }) => {
    const response = await request.get('/about');
    expect(response.status()).toBe(200);
    const headers = response.headers();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['permissions-policy']).toContain('camera=()');
  });
});
