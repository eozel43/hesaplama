import { test, expect } from '@playwright/test';
import { STUDENT_DISCOUNTS, addWelfareShare, discountedFare, nonKart43Surcharge, roundToHalfLira, roundToLira, roundWelfare } from '../src/lib/tariffRules';

test('Refah payı: oran eklenir, tam TL veya 0,50 katına yuvarlanır', () => {
  expect(addWelfareShare(40, 5)).toBe(42);
  expect(addWelfareShare(42, 6)).toBeCloseTo(44.52, 10);
  expect(roundWelfare(44.52, 'lira')).toBe(45);
  expect(roundWelfare(44.49, 'lira')).toBe(44);
  expect(roundWelfare(44.52, 'half')).toBe(44.5);
  const halfCases: [number, number][] = [[41.2, 41], [41.24, 41], [41.25, 41.5], [41.3, 41.5], [41.74, 41.5], [41.75, 42], [41.8, 42], [42, 42]];
  for (const [value, rounded] of halfCases) expect(roundToHalfLira(value), `${value}`).toBe(rounded);
});

test('Refah payı: öğrenci ücretleri tablodaki refah paylı tam biletin indirimlisidir', () => {
  // Uygulanacak tam bilet 39 TL, %6 refah payı → 41,34; ilkokul-lise %40 indirimli 24,80 → 25.
  const fullWithShare = addWelfareShare(39, 6);
  expect(fullWithShare).toBeCloseTo(41.34, 10);
  expect(discountedFare(fullWithShare, 40)).toBeCloseTo(24.804, 10);
  expect(roundWelfare(discountedFare(fullWithShare, 40), 'lira')).toBe(25);
  expect(roundWelfare(discountedFare(fullWithShare, 20), 'lira')).toBe(33); // 33,072
});

test('Kart-43 dışı ek ücret, EÜTS tablosundaki dilimlere uyar', () => {
  const cases: [number, number][] = [
    [0, 1], [5, 1], [5.01, 2], [10, 2], [15, 3], [35, 7], [35.01, 8], [38, 8], [40, 8],
    [40.01, 9], [42, 9], [45, 9], [45.01, 10], [95.01, 20], [100, 20],
  ];
  for (const [fare, surcharge] of cases) expect(nonKart43Surcharge(fare), `${fare} TL`).toBe(surcharge);
  expect(38 + nonKart43Surcharge(38)).toBe(46);
});

test('Tam TL yuvarlama, 0,5 ve üzeri küsuratı yukarı yuvarlar', () => {
  expect(roundToLira(41.8)).toBe(42);
  expect(roundToLira(27.5)).toBe(28);
  expect(roundToLira(27.49)).toBe(27);
  expect(roundToLira(25 * 1.1)).toBe(28);
});

test('Yeni sistem: öğrenci binişleri tam ücretten indirimli hesaplanır', () => {
  expect(STUDENT_DISCOUNTS).toEqual({ ilkokul_lise: 40, uni_ogrenci: 20 });
  expect(discountedFare(38, 40)).toBe(22.8);
  expect(discountedFare(38, 20)).toBe(30.4);
  expect(roundToLira(discountedFare(42, 40))).toBe(25);
  expect(roundToLira(discountedFare(42, 20))).toBe(34);
  // Hesaplanan (yuvarlanmamış) tam bilet: 38 × 1,10 = 41,80
  expect(roundToLira(discountedFare(38 * 1.1, 40))).toBe(25);
  expect(roundToLira(discountedFare(38 * 1.1, 20))).toBe(33);
  // 0,5 sınırı: 45 × %60 = 27 tam; 47,5 tam ücrette %40 indirim 28,5 → 29
  expect(roundToLira(discountedFare(47.5, 40))).toBe(29);
});
