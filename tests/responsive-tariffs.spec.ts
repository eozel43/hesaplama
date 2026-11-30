import { type Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { readFileSync } from 'node:fs';
const constants = JSON.parse(readFileSync(new URL('../src/data/constants.json', import.meta.url), 'utf8'));

const signIn = (page: Page, data: unknown = constants) => page.addInitScript((d) => {
  localStorage.setItem('isAuth', 'true');
  localStorage.setItem('isAdmin', 'true');
  localStorage.setItem('appConstants', JSON.stringify(d));
}, data);

for (const width of [320, 390, 768, 1280]) {
  test(`tariffs and layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await signIn(page, { ...constants, TARIFF_VERSION: 'old', TICKET_TYPES: constants.TICKET_TYPES.map((t: { price: number }) => ({ ...t, price: 1 })) });
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Tarife dengeleme', exact: true })).toBeVisible();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('appConstants')!).TICKET_TYPES.map((t: {price: number}) => t.price))).toEqual([38, 25, 22, 46, 49, 31, 28, 15, 13]);
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(await fits()).toBe(true);
    const values = page.locator('.period input');
    await expect(values).toHaveCount(6);
    await expect(values.nth(0)).toHaveValue('90,67');
    await expect(values.nth(2)).toHaveValue('134,75');
    for (const [index, input] of (await values.all()).entries()) await input.fill(index % 2 ? '110' : '100');
    await page.getByRole('button', { name: 'Senaryoyu hesapla' }).click();
    await expect(values.nth(0)).toHaveValue('100,00');
    await expect(page.getByRole('heading', { name: 'Tarife yansımaları', exact: true })).toBeVisible();
    const tariffRows = page.locator('.tariff-comparison tbody tr');
    await expect(tariffRows).toHaveCount(9);
    await expect(tariffRows.first().locator('td').nth(1)).toHaveText('41,80');
    await expect(tariffRows.first().locator('td').nth(2)).toHaveText('42,00');
    const nonKart43 = tariffRows.nth(3);
    await expect(nonKart43.locator('td').nth(1)).toHaveText('50,80');
    await expect(nonKart43.locator('td').nth(2)).toHaveText('51,00');
    await expect(nonKart43.locator('th')).toHaveText('Kart-43 Dışındaki Kartlarla Biniş');
    // Uygulanacak ücret her genişlikte ekranın içinde görünür (mobilde kart düzeni).
    if (width < 640) expect(await tariffRows.first().locator('.applied-price').evaluate(el => el.getBoundingClientRect().right <= window.innerWidth)).toBe(true);
    await expect(page.locator('.calculation-output > div')).toHaveCSS('opacity', '1');
    expect(await fits()).toBe(true);
    await page.screenshot({ path: `tmp/calculation-${width}.png`, fullPage: true });
    await page.emulateMedia({ media: 'print' });
    for (const value of await values.all()) await expect(value).toBeVisible();
    await expect(page.locator('.signature-block')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Senaryoyu hesapla' })).toBeHidden();
    await expect(page.locator('.decision-band')).toBeVisible();
    if (width === 1280) await page.screenshot({ path: 'tmp/corporate-print.png', fullPage: true });
    await page.emulateMedia({ media: 'screen' });
    if (width === 390) {
      await page.getByRole('button', { name: 'Renk temasını değiştir' }).click();
      await page.screenshot({ path: 'tmp/corporate-dark.png', fullPage: true });
      await page.getByRole('button', { name: 'Renk temasını değiştir' }).click();
    }
    await page.getByRole('button', { name: 'Sıfırla', exact: true }).click();
    await expect(values.nth(0)).toHaveValue('90,67');
    await expect(values.nth(2)).toHaveValue('134,75');
    await page.getByRole('button', { name: 'Tarife dengeleme', exact: true }).click();
    const region = page.getByRole('region', { name: 'Tarife dengeleme tablosu' });
    await expect(region).toBeVisible();
    expect(await fits()).toBe(true);
    expect(await region.evaluate(el => el.getBoundingClientRect().right <= window.innerWidth)).toBe(true);
    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(9);
    for (const [index, ticket] of constants.TICKET_TYPES.entries()) {
      await expect(rows.nth(index).locator('td').nth(4)).toHaveText(ticket.price.toFixed(2).replace('.', ','));
    }
    if (width < 640) {
      // Kart düzeni: yatay kaydırma yok, nihai ücret görünür.
      expect(await region.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await rows.first().locator('.col-final').scrollIntoViewIfNeeded();
      await expect(rows.first().locator('.col-final')).toBeInViewport({ ratio: 1 });
    } else if (width < 1280) {
      await region.evaluate(el => { el.scrollLeft = el.scrollWidth; });
      expect(await region.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    }
    await page.screenshot({ path: `tmp/responsive-${width}.png`, fullPage: true });
  });
}

test('eksik kalem varken toplam ve tarife yansıması üretilmez', async ({ page }) => {
  await signIn(page);
  await page.goto('/');
  const values = page.locator('.period input');
  await values.nth(1).fill('100');
  await values.nth(3).fill('140');
  await page.getByRole('button', { name: 'Senaryoyu hesapla' }).click();
  await expect(page.getByRole('alert')).toContainText('Ağırlıklı toplam hesaplanmadı. Personel gideri için başlangıç ve bitiş değerleri eksik.');
  await expect(page.locator('.total-summary')).toHaveCount(0);
  await expect(page.locator('.tariff-comparison')).toHaveCount(0);
  await values.nth(4).fill('22104');
  await values.nth(5).fill('28.075');
  await page.getByRole('button', { name: 'Senaryoyu hesapla' }).click();
  await expect(values.nth(5)).toHaveValue('28.075,00');
  await expect(page.locator('.total-summary')).toBeVisible();
});

test('ağırlık seçimi hesaplamayı değiştirir', async ({ page }) => {
  await signIn(page);
  await page.goto('/');
  await expect(page.getByRole('group', { name: 'Personel gideri' })).toBeVisible();
  await expect(page.getByText('Yıl seçildiğinde o yılın asgari ücreti otomatik doldurulur.')).toBeVisible();
  const select = page.getByLabel('Ağırlıklar', { exact: true });
  await expect(select).toHaveValue('current');
  // Seçenekler oranları doğrudan yazar
  await expect(select.locator('option')).toHaveText([
    'Mevcut: Yakıt %34, TÜFE %33, Personel gideri %33',
    'Yeni: Yakıt %39, TÜFE %25, Personel gideri %36',
  ]);

  // Yakıt %10, TÜFE %20, personel gideri %30 artış
  const values = page.locator('.period input');
  for (const [index, value] of ['100', '110', '100', '120', '100', '130'].entries()) await values.nth(index).fill(value);
  await page.getByRole('button', { name: 'Senaryoyu hesapla' }).click();
  // Mevcut: 0,34×10 + 0,33×20 + 0,33×30 = 19,90
  await expect(page.locator('.total-value')).toHaveText('+19,90%');
  await expect(page.locator('.result-card[data-tone="wage"] .result-value')).toHaveText('+9,90%');

  // Yeni: 0,39×10 + 0,25×20 + 0,36×30 = 19,70 — yeniden hesaplamaya gerek kalmadan güncellenir
  await select.selectOption('new');
  await expect(page.locator('.total-value')).toHaveText('+19,70%');
  await expect(page.locator('.result-card[data-tone="fuel"] .result-value')).toHaveText('+3,90%');
  await expect(page.locator('.result-card[data-tone="tufe"] .result-value')).toHaveText('+5,00%');
  await expect(page.locator('.result-card[data-tone="wage"] .result-value')).toHaveText('+10,80%');
  await expect(page.locator('.result-card[data-tone="wage"] .result-label')).toContainText('ağırlık %36');
  await expect(page.getByRole('heading', { name: 'Personel gideri sonucu' })).toBeVisible();

  await select.selectOption('current');
  await expect(page.locator('.total-value')).toHaveText('+19,90%');
});

for (const width of [390, 1280]) {
  test(`başlık ve ağırlık seçimi kaydırınca üstte kalır (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await signIn(page);
    await page.goto('/');
    const values = page.locator('.period input');
    for (const [index, value] of ['100', '110', '100', '120', '100', '130'].entries()) await values.nth(index).fill(value);
    await page.getByRole('button', { name: 'Senaryoyu hesapla' }).click();
    const header = page.locator('.parameter-header');
    // fill() alanları görünür yapmak için sayfayı kaydırır; başa dönüp durağan hali kontrol et
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(header).not.toHaveClass(/is-stuck/);
    const description = page.getByText('Başlangıç ve bitiş dönemlerini karşılaştırarak maliyet değişimini hesaplayın.');
    await expect(description).toBeInViewport();
    const restingHeight = (await header.boundingBox())!.height;

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(header).toHaveClass(/is-stuck/);
    const box = await header.boundingBox();
    expect(Math.round(box!.y)).toBeLessThanOrEqual(0);
    await expect(page.getByRole('heading', { name: 'Hesaplama parametreleri' })).toBeInViewport();
    const select = page.getByLabel('Ağırlıklar', { exact: true });
    await expect(select).toBeInViewport();
    // Açıklama şeritte değil; kaydırınca yukarı çıkar
    await expect(description).not.toBeInViewport();
    // Yapışınca ölçü değişmez (değişseydi alttaki içerik kayar, tıklamalar boşa giderdi)
    // (Firefox kesirli ölçüleri piksel altında farklı yuvarlar; 1px tolerans)
    expect(Math.abs(box!.height - restingHeight)).toBeLessThan(1);
    // Yapışık şerit sayfanın küçük bir kısmını kaplar
    // (mobilde seçili ağırlık metni iki satıra kırılır)
    expect(box!.height).toBeLessThan(width < 640 ? 155 : 100);
    // Mobilde seçili metin kırpılmadan tam görünür
    if (width < 640) {
      const face = header.locator('.select-face');
      await expect(face).toHaveText('Mevcut: Yakıt %34, TÜFE %33, Personel gideri %33');
      expect(await face.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }

    // Üstte dururken seçim değiştirilebilir ve sonuç güncellenir
    await select.selectOption('new');
    await expect(page.locator('.total-value')).toHaveText('+19,70%');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `tmp/sticky-${width}.png` });

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(header).not.toHaveClass(/is-stuck/);
  });
}

test('silinen kayıt geri alınabilir', async ({ page }) => {
  await signIn(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Yönetim paneli' }).click();
  await page.getByRole('button', { name: '2026-08 kaydını sil' }).click();
  await expect(page.getByText('2026-08 kaydı silindi.')).toBeVisible();
  await expect(page.getByRole('button', { name: '2026-08 kaydını sil' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Geri al' }).click();
  await expect(page.getByRole('button', { name: '2026-08 kaydını sil' })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('appConstants')!).TUIK_MOCK_DATA['2026-08'])).toBe(134.75);
});

test('çıkış yönetim verilerini silmez', async ({ page }) => {
  await signIn(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Çıkış' }).click();
  await expect(page.getByRole('button', { name: 'Sisteme giriş' })).toBeVisible();
  expect(await page.evaluate(() => [localStorage.getItem('isAuth'), localStorage.getItem('appConstants') !== null])).toEqual([null, true]);
});
