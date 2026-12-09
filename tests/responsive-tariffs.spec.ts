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

for (const width of [390, 1280]) {
  test(`refah payı sayfası uygulanacak ücretlere oran ekleyip yuvarlar (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await signIn(page);
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Ana menü' });
    await expect(nav.getByRole('button').nth(1)).toHaveText('Refah payı');
    // Hesaplama yapılmadan sayfa, hesaplama ekranına yönlendirir.
    await nav.getByRole('button', { name: 'Refah payı', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Önce hesaplama yapın' })).toBeVisible();
    await page.getByRole('button', { name: 'Hesaplama ekranına git' }).click();

    const values = page.locator('.period input');
    for (const [index, input] of (await values.all()).entries()) await input.fill(index % 2 ? '110' : '100');
    await page.getByRole('button', { name: 'Senaryoyu hesapla' }).click();
    const applied = await page.locator('.tariff-comparison tbody tr .applied-price').allTextContents();

    // Hesaplama ekranındaki tarife yansımaları tablosu da Excel olarak indirilebilir.
    const [calcDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Excel olarak indir' }).click(),
    ]);
    expect(calcDownload.suggestedFilename()).toMatch(/^tarife-yansimalari-\d{4}-\d{2}-\d{2}\.xlsx$/);
    await calcDownload.saveAs(`tmp/tarife-yansimalari-${width}.xlsx`);
    expect(readFileSync(`tmp/tarife-yansimalari-${width}.xlsx`).subarray(0, 2).toString()).toBe('PK');

    await nav.getByRole('button', { name: 'Refah payı', exact: true }).click();
    const rows = page.locator('.tariff-comparison tbody tr');
    await expect(rows).toHaveCount(applied.length);
    // Oran girilmeden uygulanacak ücretler aynen görülür.
    expect(await rows.locator('td:nth-of-type(1)').allTextContents()).toEqual(applied);
    expect(await rows.locator('.applied-price').allTextContents()).toEqual(applied);

    // %0 refah payında öğrenci ücretleri de hesaplama ekranındaki uygulanacak ücrette kalır.
    for (const index of [2, 5]) await expect(rows.nth(index).locator('td').nth(1)).toHaveText('—');

    // Tam bilet 42,00 → %6 refah payı → 44,52
    await page.getByLabel('Refah payı oranı').fill('6');
    await expect(rows.first().locator('td').nth(1)).toHaveText('44,52');
    await expect(rows.first().locator('.applied-price')).toHaveText('45,00');
    await expect(rows.nth(3).locator('.applied-price')).toHaveText('54,00'); // 45 + 9 EÜTS ek ücreti
    // Öğrenci tarifeleri tablodaki refah paylı tam bilete bağlı: 42 × 1,06 = 44,52;
    // ilkokul-lise %40 indirimli 26,712 → 27, üniversite %20 indirimli 35,616 → 36.
    await expect(rows.nth(2).locator('td').nth(1)).toHaveText('26,71');
    await expect(rows.nth(2).locator('.applied-price')).toHaveText('27,00');
    await expect(rows.nth(5).locator('td').nth(1)).toHaveText('35,62');
    await expect(rows.nth(5).locator('.applied-price')).toHaveText('36,00');
    // Seçilen yuvarlamanın açıklaması, seçenek düğmelerinin hemen altında (sabit şeridin içinde) görünür.
    const hint = page.locator('.welfare-bar .choice-hint');
    await expect(hint).toHaveText("Küsurat 0,50 TL ve üzerindeyse bir üst, altındaysa bir alt tam TL'ye yuvarlanır.");
    const below = () => page.evaluate(() => {
      const seg = document.querySelector('.welfare-bar .choice--hinted .segmented')!.getBoundingClientRect();
      const h = document.querySelector('.welfare-bar .choice-hint')!.getBoundingClientRect();
      return h.top >= seg.bottom && h.top - seg.bottom < 12 && Math.abs(h.left - seg.left) < 1;
    });
    expect(await below()).toBe(true);
    await page.getByRole('button', { name: '0,50 TL katları' }).click();
    await expect(hint).toContainText('En yakın 0,50 TL katına yuvarlanır');
    expect(await below()).toBe(true);
    await expect(rows.first().locator('.applied-price')).toHaveText('44,50');
    await expect(rows.nth(3).locator('.applied-price')).toHaveText('53,50');
    await expect(rows.nth(2).locator('.applied-price')).toHaveText('26,50');
    await expect(rows.nth(5).locator('.applied-price')).toHaveText('35,50');

    // Biniş türü seçimi: varsayılan olarak öğrenci tarifeleri (02.12.2026 Meclis kararı) hariç hepsi seçili.
    const checks = page.locator('.tariff-comparison tbody input[type="checkbox"]');
    const allCheck = page.getByRole('checkbox', { name: 'Tüm biniş türlerine refah payı ekle' });
    const studentRows = [2, 5]; // İlkokul-Lise Biniş, Üniversite Öğrenci Biniş
    const warning = page.locator('.welfare-warning');
    await expect(checks).toHaveCount(applied.length);
    for (const [index, check] of (await checks.all()).entries()) {
      if (studentRows.includes(index)) await expect(check).not.toBeChecked();
      else await expect(check).toBeChecked();
    }
    // Seçili değilken öğrenci tarifeleri, refah paylı tam bilete göre Meclis kararıyla otomatik hesaplanır.
    await expect(rows.nth(2)).toContainText('Meclis kararı: refah paylı tam biletin (44,52) %40 indirimlisi');
    await expect(rows.nth(5)).toContainText('Meclis kararı: refah paylı tam biletin (44,52) %20 indirimlisi');
    await expect(warning).toHaveCount(0);
    // Özet yazısı sabit şeritte, "Refah payı" başlığının altında durur.
    const summary = page.locator('.welfare-bar .section-title h2 + .welfare-summary');
    await expect(summary).toContainText('9 biniş türünden seçilen 7 tanesinin uygulanacak ücretine %6,00 refah payı eklenmiştir.');
    await expect(page.locator('.tariff-comparison .table-heading p')).toHaveCount(0);
    await expect(allCheck).not.toBeChecked();
    expect(await allCheck.evaluate(el => (el as HTMLInputElement).indeterminate)).toBe(true);

    // Öğrenci tarifesi seçilirse refah payı eklenir ama uyarı verilir.
    // Öğrenci tarifesine refah payı doğrudan eklenince (26,50 → 25 × 1,06 = 26,50) uyarı çıkar.
    await rows.nth(2).getByRole('checkbox').check();
    await expect(rows.nth(2).locator('td').nth(1)).toHaveText('26,50');
    await expect(warning).toBeVisible();
    await expect(warning).toContainText('İlkokul-Lise Biniş için refah payı seçildi.');
    await expect(warning).toContainText('02.12.2026 tarihli Meclis kararına göre');
    await expect(rows.nth(2)).toContainText('Uyarı: Meclis kararına göre refah payı eklenmez');
    await rows.nth(5).getByRole('checkbox').check();
    await expect(warning).toContainText('İlkokul-Lise Biniş ve Üniversite Öğrenci Biniş için refah payı seçildi.');
    await expect(allCheck).toBeChecked();
    await rows.nth(2).getByRole('checkbox').uncheck();
    await rows.nth(5).getByRole('checkbox').uncheck();
    await expect(warning).toHaveCount(0);

    // İşareti kaldırılan tür uygulanacak ücrette kalır.
    await rows.nth(1).getByRole('checkbox').uncheck();
    await expect(rows.nth(1).locator('.applied-price')).toHaveText(applied[1]);
    await expect(rows.nth(1).locator('td').nth(1)).toHaveText('—');
    await expect(rows.nth(1)).toContainText('Refah payı eklenmiyor');
    // Tam bilet seçili olmasa da Kart-43 dışı, refah paylı tam bilet üzerinden hesaplanmaya devam eder.
    await rows.first().getByRole('checkbox').uncheck();
    await expect(rows.first().locator('.applied-price')).toHaveText('42,00');
    await expect(rows.nth(3).locator('.applied-price')).toHaveText('53,50');
    // Tam bilete refah payı eklenmeyince öğrenci tarifeleri de uygulanacak ücrette kalır.
    for (const index of studentRows) {
      await expect(rows.nth(index).locator('.applied-price')).toHaveText(applied[index]);
      await expect(rows.nth(index).locator('td').nth(1)).toHaveText('—');
    }
    await expect(rows.nth(2)).toContainText('Meclis kararı: Eşel Mobil tam biletin %40 indirimlisi; tam bilete refah payı eklenmedi');
    await rows.first().getByRole('checkbox').check();
    await expect(rows.first().locator('.applied-price')).toHaveText('44,50');
    await expect(rows.nth(2).locator('.applied-price')).toHaveText('26,50');

    // Ayarlar sayfa değişince korunur.
    await nav.getByRole('button', { name: 'Hesaplama ekranı', exact: true }).click();
    await nav.getByRole('button', { name: 'Refah payı', exact: true }).click();
    await expect(page.getByLabel('Refah payı oranı')).toHaveValue('6');
    await expect(page.getByRole('button', { name: '0,50 TL katları' })).toHaveAttribute('aria-pressed', 'true');
    await expect(rows.nth(1).getByRole('checkbox')).not.toBeChecked();
    await expect(rows.nth(2).getByRole('checkbox')).not.toBeChecked();
    await allCheck.check();
    for (const check of await checks.all()) await expect(check).toBeChecked();
    await expect(warning).toBeVisible();
    await rows.nth(1).getByRole('checkbox').uncheck();

    // Excel indirme: tarife adlarıyla birlikte tüm hesaplanan değerler.
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Excel olarak indir' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^refah-payi-ucretleri-\d{4}-\d{2}-\d{2}\.xlsx$/);
    await download.saveAs(`tmp/refah-${width}.xlsx`);
    const bytes = readFileSync(`tmp/refah-${width}.xlsx`);
    expect(bytes.subarray(0, 2).toString()).toBe('PK');

    await page.getByLabel('Refah payı oranı').fill('abc');
    await expect(page.getByRole('alert')).toContainText('Refah payı bir sayı olmalıdır');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByLabel('Refah payı oranı').fill('6');
    await page.screenshot({ path: `tmp/refah-${width}.png`, fullPage: true });

    // Ücret sütunları ve başlıkları ekranda (tablo düzeninde) ve baskıda ortalıdır; biniş türü sola dayalıdır.
    const alignments = () => page.evaluate(() => [...document.querySelectorAll('.tariff-comparison tr')].map(tr =>
      [...tr.children].map(c => getComputedStyle(c).textAlign)));
    const expectCentered = (cells: string[][]) => {
      for (const row of cells) { expect(row[0]).toBe('left'); expect(row.slice(1).every(a => a === 'center')).toBe(true); }
    };
    if (width >= 640) expectCentered(await alignments());
    await page.emulateMedia({ media: 'print' });
    expectCentered(await alignments());
    if (width === 1280) await page.screenshot({ path: 'tmp/refah-print.png', fullPage: true });
    await page.emulateMedia({ media: 'screen' });

    // Oran ve yuvarlama şeridi kaydırınca üstte kalır ve kullanılabilir.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const bar = page.locator('.welfare-bar');
    await expect(bar).toHaveClass(/is-stuck/);
    await expect.poll(() => bar.evaluate(el => Math.round(el.getBoundingClientRect().top))).toBeLessThanOrEqual(0);
    await expect(page.getByLabel('Refah payı oranı')).toBeInViewport();
    await expect(page.locator('.welfare-summary')).toBeInViewport();
    await page.getByLabel('Refah payı oranı').fill('7');
    await expect(rows.first().locator('td').nth(1)).toHaveText('44,94');
    await page.screenshot({ path: `tmp/refah-sticky-${width}.png` });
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
  const weightsGroup = page.getByRole('group', { name: 'Ağırlıklar' });
  await expect(weightsGroup.getByRole('button')).toHaveText(['Eski', 'Yeni']);
  // Varsayılan: yeni ağırlıklar
  await expect(weightsGroup.getByRole('button', { name: 'Yeni' })).toHaveAttribute('aria-pressed', 'true');
  // Seçili ağırlıkların oranları açıklama panelinde yazar
  const weightSummary = page.locator('.parameter-summary dd').first();
  await expect(weightSummary).toHaveText('Yeni: Yakıt %39, TÜFE %25, Personel gideri %36');

  // Yakıt %10, TÜFE %20, personel gideri %30 artış
  const values = page.locator('.period input');
  for (const [index, value] of ['100', '110', '100', '120', '100', '130'].entries()) await values.nth(index).fill(value);
  await page.getByRole('button', { name: 'Senaryoyu hesapla' }).click();
  // Yeni: 0,39×10 + 0,25×20 + 0,36×30 = 19,70
  await expect(page.locator('.total-value')).toHaveText('+19,70%');
  await expect(page.locator('.result-card[data-tone="fuel"] .result-value')).toHaveText('+3,90%');
  await expect(page.locator('.result-card[data-tone="tufe"] .result-value')).toHaveText('+5,00%');
  await expect(page.locator('.result-card[data-tone="wage"] .result-value')).toHaveText('+10,80%');
  await expect(page.locator('.result-card[data-tone="wage"] .result-label')).toContainText('ağırlık %36');
  await expect(page.getByRole('heading', { name: 'Personel gideri sonucu' })).toBeVisible();

  // Eski: 0,34×10 + 0,33×20 + 0,33×30 = 19,90 — yeniden hesaplamaya gerek kalmadan güncellenir
  await weightsGroup.getByRole('button', { name: 'Eski' }).click();
  await expect(weightSummary).toHaveText('Eski: Yakıt %34, TÜFE %33, Personel gideri %33');
  await expect(page.locator('.total-value')).toHaveText('+19,90%');
  await expect(page.locator('.result-card[data-tone="wage"] .result-value')).toHaveText('+9,90%');
  await expect(page.locator('.total-summary')).toContainText('eski ağırlıklar');

  await weightsGroup.getByRole('button', { name: 'Yeni' }).click();
  await expect(page.locator('.total-value')).toHaveText('+19,70%');
});

test('eski kayıtta yeni oranlar eski sete yazılmışsa eski ve yeni ağırlıklar ayrışır', async ({ page }) => {
  // Yeni ağırlık seti ayrı saklanmadan önceki kayıt: tek set var ve içinde yeni oranlar duruyor
  const { NEW_WEIGHTS, ...legacy } = constants;
  await signIn(page, { ...legacy, WEIGHTS: NEW_WEIGHTS });
  await page.goto('/');
  const weightsGroup = page.getByRole('group', { name: 'Ağırlıklar' });
  const weightSummary = page.locator('.parameter-summary dd').first();
  await expect(weightSummary).toHaveText('Yeni: Yakıt %39, TÜFE %25, Personel gideri %36');
  await weightsGroup.getByRole('button', { name: 'Eski' }).click();
  await expect(weightSummary).toHaveText('Eski: Yakıt %34, TÜFE %33, Personel gideri %33');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('appConstants')!));
  expect(saved.WEIGHTS).toEqual({ fuel: 0.34, tufe: 0.33, wage: 0.33 });
  expect(saved.NEW_WEIGHTS).toEqual({ fuel: 0.39, tufe: 0.25, wage: 0.36 });

  // Yönetim panelinde iki set ayrı ayrı düzenlenir; biri diğerini etkilemez
  await page.getByRole('button', { name: 'Yönetim paneli' }).click();
  await page.getByRole('tab', { name: 'Ağırlıklar' }).click();
  const oldSet = page.getByRole('group', { name: 'Eski ağırlıklar' });
  const newSet = page.getByRole('group', { name: 'Yeni ağırlıklar' });
  await expect(oldSet.getByLabel('Yakıt ağırlığı (%)')).toHaveValue('34');
  await expect(newSet.getByLabel('Yakıt ağırlığı (%)')).toHaveValue('39');
  await newSet.getByLabel('Yakıt ağırlığı (%)').fill('40');
  await expect(newSet).toContainText('Ağırlıkların toplamı %100 olmalıdır');
  await expect(oldSet).not.toContainText('Ağırlıkların toplamı %100 olmalıdır');
  await newSet.getByLabel('TÜFE ağırlığı (%)').fill('24');
  await expect(newSet).not.toContainText('Ağırlıkların toplamı %100 olmalıdır');
  await page.getByRole('button', { name: 'Hesaplama ekranı' }).click();
  await expect(weightSummary).toHaveText('Eski: Yakıt %34, TÜFE %33, Personel gideri %33');
  await page.getByRole('group', { name: 'Ağırlıklar' }).getByRole('button', { name: 'Yeni' }).click();
  await expect(weightSummary).toHaveText('Yeni: Yakıt %40, TÜFE %24, Personel gideri %36');
  // Taşınmış kayıtta düzenlemeler iki sete ayrı yazılır (signIn her yüklemede eski kaydı geri yazdığı için reload yerine kayıt okunur)
  const edited = await page.evaluate(() => JSON.parse(localStorage.getItem('appConstants')!));
  expect(edited.WEIGHTS).toEqual({ fuel: 0.34, tufe: 0.33, wage: 0.33 });
  expect(edited.NEW_WEIGHTS).toEqual({ fuel: 0.4, tufe: 0.24, wage: 0.36 });
});

test('yeni sistemde öğrenci tarifeleri tam bilet üzerinden indirimli hesaplanır', async ({ page }) => {
  await signIn(page);
  await page.goto('/');
  await expect(page.getByRole('listitem').filter({ hasText: '02.12.2026 tarihli Meclis Kararına istinaden' })).toContainText('%40 indirimli');
  const system = page.getByRole('group', { name: 'Tarife sistemi' });
  const oldButton = system.getByRole('button', { name: 'Eski' });
  const newButton = system.getByRole('button', { name: 'Yeni' });
  // Varsayılan: yeni sistem
  await expect(newButton).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.parameter-summary dd').nth(1)).toContainText('Yeni sistem');

  // Tüm kalemlerde %10 artış: tam bilet 38 × 1,10 = 41,80 → 42
  const values = page.locator('.period input');
  for (const [index, value] of ['100', '110', '100', '110', '100', '110'].entries()) await values.nth(index).fill(value);
  await page.getByRole('button', { name: 'Senaryoyu hesapla' }).click();
  const rows = page.locator('.tariff-comparison tbody tr');
  const row = (name: string) => rows.filter({ has: page.getByRole('rowheader', { name, exact: false }) });
  const cells = (name: string) => row(name).locator('td');
  await expect(cells('Tam Bilet').nth(2)).toHaveText('42,00');

  // Yeni sistem, hesaplanan tam bilet üzerinden: 41,80 × %60 = 25,08 → 25; 41,80 × %80 = 33,44 → 33.
  // Yuvarlanmış 42 kullanılsaydı üniversite 33,60 → 34 olurdu.
  await expect(cells('İlkokul-Lise Biniş').nth(1)).toHaveText('25,08');
  await expect(cells('İlkokul-Lise Biniş').nth(2)).toHaveText('25,00');
  await expect(row('İlkokul-Lise Biniş').locator('th small')).toHaveText('Hesaplanan tam biletin %40 indirimlisi');
  await expect(cells('Üniversite Öğrenci Biniş').nth(1)).toHaveText('33,44');
  await expect(cells('Üniversite Öğrenci Biniş').nth(2)).toHaveText('33,00');
  await expect(row('Üniversite Öğrenci Biniş').locator('th small')).toHaveText('Hesaplanan tam biletin %20 indirimlisi');
  // Diğer üniversite tarifeleri ve diğer biletler değişmez
  await expect(cells('Üniversite İkamet Kart Biniş').nth(1)).toHaveText('30,80');
  await expect(cells('Basın Kartı Biniş').nth(2)).toHaveText('28,00');
  await expect(page.locator('.table-footnote')).toContainText('Yeni sistemde İlkokul-Lise Biniş ücreti');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: 'tmp/tariff-system-new.png', fullPage: true });

  // Eski sistem: kendi ücreti üzerinden aynı oran (22 × 1,10 = 24,20; 31 × 1,10 = 34,10). Yeniden hesaplamaya gerek yok.
  await oldButton.click();
  await expect(oldButton).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.parameter-summary dd').nth(1)).toContainText('Eski sistem');
  await expect(cells('İlkokul-Lise Biniş').nth(1)).toHaveText('24,20');
  await expect(cells('İlkokul-Lise Biniş').nth(2)).toHaveText('24,00');
  await expect(row('İlkokul-Lise Biniş').locator('th small')).toHaveCount(0);
  await expect(cells('Üniversite Öğrenci Biniş').nth(1)).toHaveText('34,10');
  await expect(page.locator('.table-footnote')).not.toContainText('Yeni sistemde');

  await newButton.click();
  await expect(cells('İlkokul-Lise Biniş').nth(2)).toHaveText('25,00');
});

for (const width of [390, 1280]) {
  test(`başlık, ağırlık ve tarife sistemi seçimi kaydırınca üstte kalır (${width}px)`, async ({ page }) => {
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
    // Başlık altındaki açıklama satırı kaldırıldı
    await expect(page.getByText('Başlangıç ve bitiş dönemlerini karşılaştırarak', { exact: false })).toHaveCount(0);
    const restingHeight = (await header.boundingBox())!.height;

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(header).toHaveClass(/is-stuck/);
    const box = await header.boundingBox();
    expect(Math.round(box!.y)).toBeLessThanOrEqual(0);
    await expect(page.getByRole('heading', { name: 'Hesaplama parametreleri' })).toBeInViewport();
    const weightsGroup = page.getByRole('group', { name: 'Ağırlıklar' });
    const systemGroup = page.getByRole('group', { name: 'Tarife sistemi' });
    await expect(weightsGroup).toBeInViewport();
    await expect(systemGroup).toBeInViewport();
    // Yapışınca ölçü değişmez (değişseydi alttaki içerik kayar, tıklamalar boşa giderdi)
    // (Firefox kesirli ölçüleri piksel altında farklı yuvarlar; 1px tolerans)
    expect(Math.abs(box!.height - restingHeight)).toBeLessThan(1);
    // Yapışık şerit sayfanın küçük bir kısmını kaplar (mobilde iki seçim alt alta)
    expect(box!.height).toBeLessThan(width < 640 ? 155 : 100);
    // Düğmeler en az 36px yüksek (çerçevesiyle 44px); mobilde iki grup aynı hizada başlar
    for (const button of await header.getByRole('button').all()) expect((await button.boundingBox())!.height).toBeGreaterThan(35.5);
    if (width < 640) {
      const [w, s] = await Promise.all([weightsGroup.boundingBox(), systemGroup.boundingBox()]);
      expect(Math.abs(w!.x - s!.x)).toBeLessThan(1);
    }

    // Üstte dururken seçimler değiştirilebilir ve sonuç güncellenir
    await expect(page.locator('.total-value')).toHaveText('+19,70%');
    await weightsGroup.getByRole('button', { name: 'Eski' }).click();
    await expect(page.locator('.total-value')).toHaveText('+19,90%');
    await systemGroup.getByRole('button', { name: 'Eski' }).click();
    await expect(systemGroup.getByRole('button', { name: 'Eski' })).toHaveAttribute('aria-pressed', 'true');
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

test('Netlify "Powered by Netlify" rozeti baskıda görünmez', async ({ page }) => {
  await signIn(page);
  await page.goto('/');
  // Netlify'ın ücretsiz planda eklediği iframe'in aynısı (kimlik ve satır içi stil Netlify betiğinden).
  await page.evaluate(() => {
    const frame = document.createElement('iframe');
    frame.id = 'nl-badge-frame';
    frame.title = 'Powered by Netlify';
    frame.style.cssText = 'position:fixed;bottom:0;right:0;border:0;width:216px;height:92px;z-index:2147483645;';
    document.body.appendChild(frame);
  });
  const badge = page.locator('#nl-badge-frame');
  await expect(badge).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(badge).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await expect(badge).toBeVisible();
});
