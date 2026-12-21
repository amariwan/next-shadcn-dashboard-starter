import { expect, test, type Page } from '@playwright/test';

type Theme = 'light' | 'dark';

const DESKTOP = { width: 1280, height: 800 };
const MOBILE = { width: 390, height: 844 };

async function prepare(page: Page, theme: Theme, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  await page.addInitScript((value) => {
    localStorage.setItem('theme', value);
  }, theme);
}

async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

async function signIn(page: Page) {
  await page.goto('/auth/sign-in');
  await page.getByLabel('Email').fill(process.env.E2E_EMAIL ?? 'admin@example.com');
  await page.getByLabel('Password').fill(process.env.E2E_PASSWORD ?? 'admin123');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL('**/dashboard/**');
}

const SCREENSHOT = { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.01 } as const;
const TOGGLE_SHORTCUT = process.platform === 'darwin' ? 'Meta+k' : 'Control+k';

test.describe('visual regression', () => {
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'Screenshot baselines are maintained on Chromium.'
  );
  test.setTimeout(120_000);

  for (const theme of ['light', 'dark'] as const) {
    test(`landing ${theme} desktop`, async ({ page }) => {
      await prepare(page, theme, DESKTOP);
      await page.goto('/');
      await settle(page);
      await expect(page).toHaveScreenshot(`landing-${theme}-desktop.png`, SCREENSHOT);
    });

    test(`sign-in ${theme} desktop`, async ({ page }) => {
      await prepare(page, theme, DESKTOP);
      await page.goto('/auth/sign-in');
      await settle(page);
      await expect(page).toHaveScreenshot(`sign-in-${theme}-desktop.png`, SCREENSHOT);
    });

    test(`about ${theme} desktop`, async ({ page }) => {
      await prepare(page, theme, DESKTOP);
      await page.goto('/about');
      await settle(page);
      await expect(page).toHaveScreenshot(`about-${theme}-desktop.png`, SCREENSHOT);
    });
  }

  test('landing light mobile', async ({ page }) => {
    await prepare(page, 'light', MOBILE);
    await page.goto('/');
    await settle(page);
    await expect(page).toHaveScreenshot('landing-light-mobile.png', SCREENSHOT);
  });

  test('sign-in light mobile', async ({ page }) => {
    await prepare(page, 'light', MOBILE);
    await page.goto('/auth/sign-in');
    await settle(page);
    await expect(page).toHaveScreenshot('sign-in-light-mobile.png', SCREENSHOT);
  });

  test('dashboard navigation light desktop', async ({ page }) => {
    await prepare(page, 'light', DESKTOP);
    await signIn(page);
    await page.goto('/dashboard/overview');
    await settle(page);
    await expect(page).toHaveScreenshot('dashboard-navigation-light-desktop.png', SCREENSHOT);
  });

  test('dashboard navigation dark desktop', async ({ page }) => {
    await prepare(page, 'dark', DESKTOP);
    await signIn(page);
    await page.goto('/dashboard/overview');
    await settle(page);
    await expect(page).toHaveScreenshot('dashboard-navigation-dark-desktop.png', SCREENSHOT);
  });

  test('dashboard navigation light mobile', async ({ page }) => {
    await prepare(page, 'light', MOBILE);
    await signIn(page);
    await page.goto('/dashboard/overview');
    await settle(page);
    await expect(page).toHaveScreenshot('dashboard-navigation-light-mobile.png', SCREENSHOT);
  });

  test('users data table light desktop', async ({ page }) => {
    await prepare(page, 'light', DESKTOP);
    await signIn(page);
    await page.goto('/dashboard/users');
    await settle(page);
    await expect(page).toHaveScreenshot('users-table-light-desktop.png', SCREENSHOT);
  });

  test('command palette light desktop', async ({ page }) => {
    await prepare(page, 'light', DESKTOP);
    await signIn(page);
    await page.goto('/dashboard/overview');
    await settle(page);
    await page.keyboard.press(TOGGLE_SHORTCUT);
    await expect(page.locator('input[placeholder]').first()).toBeVisible();
    await expect(page).toHaveScreenshot('command-palette-light-desktop.png', SCREENSHOT);
  });
});
