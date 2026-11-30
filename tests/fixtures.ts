import { test as base, expect } from '@playwright/test';

// Playwright'ın Firefox'u Google Fonts dosyalarını indiremiyor: document.fonts sürekli "loading"
// kalıyor, sayfanın "load" olayı hiç gelmiyor ve page.goto zaman aşımına uğruyor. Aynı fontlar
// Chromium'da ve curl ile sorunsuz iniyor; sorun bu tarayıcı sürümüne özgü.
// Firefox'ta font istekleri engellenir, sayfa yedek yazı tipiyle açılır. Chromium ve WebKit
// gerçek fontla test etmeye devam eder (genişlik/taşma kontrolleri gerçek metriklerle yapılır).
export const test = base.extend({
  // Parametre "use" değil "provide": react-hooks lint kuralı "use"u React hook'u sanıyor.
  page: async ({ page, browserName }, provide) => {
    if (browserName === 'firefox') {
      await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, route => route.abort());
    }
    await provide(page);
  },
});

export { expect };
