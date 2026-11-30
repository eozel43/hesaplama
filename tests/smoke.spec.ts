import { test, expect } from './fixtures';

test('login page loads and shows login button', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('button:has-text("Sisteme giriş")')).toBeVisible();
});
