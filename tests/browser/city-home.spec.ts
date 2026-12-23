import { test, expect } from '@playwright/test';

test.beforeEach(async ({ context, page }) => {
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.city-home')).toBeVisible();
});

test('the banner stays between the shortcuts and the tower on phones', async ({ page }) => {
  for (const width of [320, 360, 375, 390, 412, 430, 540, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => document.fonts.ready);
    const gaps = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const banner = box('.h-tow-bob');
      const tower = box('.h-sky rect[x="828.5"][y="262"]');
      const dates = document.querySelector('.h-days-scroll')!;
      return [banner.top - box('.city-shortcuts').bottom, tower.top - banner.bottom,
        dates.clientWidth - dates.scrollWidth, innerWidth - document.body.scrollWidth];
    });
    for (const gap of gaps) expect(gap, String(width)).toBeGreaterThanOrEqual(0);
  }
});

test('a guest can choose an area and keep a plan across visits', async ({ page }) => {
  await page.getByRole('button', { name: 'Choose a neighbourhood' }).click();
  await page.getByRole('searchbox', { name: 'Find a neighbourhood' }).fill('Bridgeland');
  await page.getByRole('dialog').getByRole('button', { name: /Bridgeland/ }).first().click();
  await expect(page.locator('.city-place h3')).toContainText('Drug Mart');
  await page.locator('.city-place .city-round').click();
  await page.locator('.city-guides .city-round').first().click();
  await page.reload();
  await page.getByRole('button', { name: 'My plan, 2 saved' }).click();
  const plan = page.getByRole('dialog');
  await expect(plan.locator('.city-saved')).toHaveCount(2);
  await plan.getByRole('button', { name: /Remove.*Drug Mart/ }).click();
  await expect(plan.locator('.city-saved')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(plan).toBeHidden();
});

test('phone menu, day selection and email previews work offline', async ({ page }) => {
  await page.getByRole('button', { name: 'Open menu' }).click();
  await expect(page.locator('.cw-menu-grid')).toBeVisible();
  await page.getByRole('button', { name: 'Close menu' }).click();
  const days = page.getByRole('tablist', { name: 'Choose a day' }).getByRole('tab');
  await expect(days).toHaveCount(7);
  await days.nth(2).click();
  await expect(days.nth(2)).toHaveAttribute('aria-selected', 'true');
  await page.locator('.h-digest').getByRole('button', { name: 'Thursday' }).click();
  await expect(page.locator('.h-digest .h-envelope text')).toHaveText('THU');
});
