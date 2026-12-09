import { useId, useMemo } from 'react';
import { AlertTriangle, Calculator, FileSpreadsheet, Printer } from 'lucide-react';
import ChoiceGroup from './components/ChoiceGroup';
import StickyBar from './components/StickyBar';
import { FULL_FARE_TICKET_ID, NON_KART43_TICKET_ID, STUDENT_DISCOUNTS, type WelfareRounding, addWelfareShare, discountedFare, nonKart43Surcharge, roundWelfare } from './lib/tariffRules';
import { type XlsxCell, downloadXlsx } from './lib/xlsx';

/**
 * Hesaplama ekranındaki tarife satırı: `price` mevcut ücret, `rawPrice` hesaplanan ücret,
 * `newPrice` orada bulunan "Uygulanacak ücret"tir.
 */
export interface AppliedTariffRow { id: string; name: string; price: number; rawPrice: number; newPrice: number }

const studentRule = (ticketId: string) => `Meclis kararı: Eşel Mobil tam biletin %${STUDENT_DISCOUNTS[ticketId]} indirimlisi`;

/**
 * Satırın refah payı durumu:
 * - direct: refah payı doğrudan bu ücrete eklenir (seçili satır).
 * - rule: öğrenci tarifesi seçili değil ama tam bilete refah payı eklendi; 02.12.2026 Meclis kararı
 *   gereği ücret, refah paylı tam biletin indirimlisi olarak otomatik güncellenir.
 * - none: uygulanacak ücrette kalır.
 */
type WelfareMode = 'direct' | 'rule' | 'none';

const ROUNDING_OPTIONS: { value: WelfareRounding; label: string }[] = [
    { value: 'lira', label: 'Tam TL' },
    { value: 'half', label: '0,50 TL katları' },
];
const ROUNDING_HINTS: Record<WelfareRounding, string> = {
    lira: "Küsurat 0,50 TL ve üzerindeyse bir üst, altındaysa bir alt tam TL'ye yuvarlanır.",
    half: 'En yakın 0,50 TL katına yuvarlanır (ör. 41,20 → 41,00; 41,30 → 41,50; 41,80 → 42,00).',
};

const formatNumber = (value: number) => value.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (value: number) => `${value >= 0 ? '+' : ''}${formatNumber(value)}`;

/** "5", "5,5", "%5.5" gibi girişleri sayıya çevirir; boşsa 0, geçersizse null. */
function parsePercent(raw: string): number | null {
    const cleaned = raw.replace(/[\s%]/g, '').replace(',', '.');
    if (!cleaned) return 0;
    const value = Number(cleaned);
    return Number.isFinite(value) ? value : null;
}

interface Props {
    rows: AppliedTariffRow[] | null;
    percent: string;
    onPercentChange: (value: string) => void;
    rounding: WelfareRounding;
    onRoundingChange: (value: WelfareRounding) => void;
    /** Refah payı eklenmeyecek biniş türleri; varsayılan olarak öğrenci tarifeleri (WELFARE_DEFAULT_EXCLUDED). */
    excluded: string[];
    onExcludedChange: (ids: string[]) => void;
    onGoToCalculation: () => void;
}

export default function RefahPayi({ rows, percent, onPercentChange, rounding, onRoundingChange, excluded, onExcludedChange, onGoToCalculation }: Props) {
    const id = useId();
    const parsed = parsePercent(percent);
    const percentError = parsed === null ? 'Refah payı bir sayı olmalıdır (ör. 5 veya 7,5).'
        : parsed < 0 ? 'Refah payı negatif olamaz.'
        : parsed > 100 ? "Refah payı %100'den büyük olamaz."
        : '';
    const share = percentError || parsed === null ? 0 : parsed;

    const welfareRows = useMemo(() => {
        if (!rows) return [];
        const full = rows.find(r => r.id === FULL_FARE_TICKET_ID);
        const fullFinal = full ? roundWelfare(addWelfareShare(full.newPrice, share), rounding) : 0;
        // Refah payı %0 iken tam bilete bir şey eklenmez; öğrenci ücretleri hesaplama ekranındaki gibi kalır.
        const fullHasShare = !!full && !excluded.includes(full.id) && share > 0;
        // Öğrenci tarifelerinin esası: tabloda görünen refah paylı tam bilet (uygulanacak tam ücret + refah payı).
        const studentBase = full ? addWelfareShare(full.newPrice, share) : 0;
        return rows.map(r => {
            const discount = STUDENT_DISCOUNTS[r.id];
            if (excluded.includes(r.id)) {
                if (discount !== undefined && fullHasShare) {
                    const raw = discountedFare(studentBase, discount);
                    return { ...r, included: false, mode: 'rule' as WelfareMode, raw, final: roundWelfare(raw, rounding),
                        note: `Meclis kararı: refah paylı tam biletin (${formatNumber(studentBase)}) %${discount} indirimlisi` };
                }
                // Seçilmeyen biniş türü uygulanacak ücretinde kalır.
                return { ...r, included: false, mode: 'none' as WelfareMode, raw: r.newPrice, final: r.newPrice,
                    note: discount !== undefined ? `${studentRule(r.id)}; tam bilete refah payı eklenmedi` : 'Refah payı eklenmiyor' };
            }
            // Kart-43 dışı biniş, refah paylı tam biletin üzerine EÜTS ek ücreti eklenerek bulunur
            // (tam bilet listede seçili olmasa da Kart-43 dışı seçiliyse bu kural uygulanır).
            if (r.id === NON_KART43_TICKET_ID && full) {
                const surcharge = nonKart43Surcharge(fullFinal);
                return { ...r, included: true, mode: 'direct' as WelfareMode, raw: addWelfareShare(full.newPrice, share) + surcharge, final: fullFinal + surcharge, note: '' };
            }
            const raw = addWelfareShare(r.newPrice, share);
            return { ...r, included: true, mode: 'direct' as WelfareMode, raw, final: roundWelfare(raw, rounding),
                note: discount !== undefined ? 'Uyarı: Meclis kararına göre refah payı eklenmez' : '' };
        });
    }, [rows, share, rounding, excluded]);
    const includedCount = welfareRows.filter(r => r.included).length;
    const allIncluded = includedCount === welfareRows.length;
    const toggleRow = (rowId: string, include: boolean) =>
        onExcludedChange(include ? excluded.filter(x => x !== rowId) : [...excluded, rowId]);
    const studentsIncluded = welfareRows.filter(r => r.included && STUDENT_DISCOUNTS[r.id] !== undefined);
    const roundingLabel = ROUNDING_OPTIONS.find(o => o.value === rounding)!.label;

    const exportXlsx = () => {
        const date = new Date();
        const today = date.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
        const header = ['Biniş türü', 'Refah payı uygulandı', 'Mevcut ücret (TL)', 'Hesaplanan ücret (TL)', 'Uygulanacak ücret (TL)', 'Refah paylı ücret (TL)', 'Yuvarlanmış ücret (TL)', 'Fark (TL)', 'Fark (%)', 'Not'];
        const body: XlsxCell[][] = welfareRows.map(r => {
            const diff = r.final - r.newPrice;
            const note = r.id === NON_KART43_TICKET_ID && r.included ? 'Refah paylı tam bilet + EÜTS ek ücreti' : r.note;
            const applied = r.mode === 'direct' ? 'Evet' : r.mode === 'rule' ? 'Meclis kararıyla (tam bilete bağlı)' : 'Hayır';
            return [r.name, applied, r.price, r.rawPrice, r.newPrice, r.mode === 'none' ? null : r.raw, r.final, diff, r.newPrice ? (diff / r.newPrice) * 100 : 0, note];
        });
        const rowsOut: XlsxCell[][] = [
            ['Eşel Mobil Refah Payı Cetveli'],
            ['Düzenlenme tarihi', today],
            ['Refah payı oranı (%)', share],
            ['Yuvarlama', `${roundingLabel}: ${ROUNDING_HINTS[rounding]}`],
            [],
            header,
            ...body,
            [],
            ['Mevcut, hesaplanan ve uygulanacak ücretler hesaplama ekranındaki Eşel Mobil hesabından alınmıştır.'],
            ['Kart-43 dışındaki kartlarla biniş ücreti, tam biletin yuvarlanmış refah paylı ücretine EÜTS ek ücret tablosundaki tutar eklenerek bulunur.'],
            [`02.12.2026 tarihli Meclis kararına göre ilkokul-lise öğrenci binişi Eşel Mobil Sistemine göre hesaplanan tam biniş ücreti üzerinden %${STUDENT_DISCOUNTS.ilkokul_lise}, üniversite öğrenci binişi %${STUDENT_DISCOUNTS.uni_ogrenci} indirimli uygulanır. Tam bilete refah payı eklendiğinde bu iki ücret, refah paylı tam bilet ücreti üzerinden otomatik hesaplanır.`],
        ];
        const stamp = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        downloadXlsx(`refah-payi-ucretleri-${stamp}.xlsx`, {
            name: 'Refah payı',
            rows: rowsOut,
            boldRows: [0, 5],
            columnWidths: [34, 34, 18, 21, 22, 21, 22, 12, 11, 70],
        });
    };

    if (!rows) {
        return (
            <div className="panel empty-state">
                <Calculator aria-hidden="true" />
                <h3>Önce hesaplama yapın</h3>
                <p>Refah payı, hesaplama ekranında bulunan uygulanacak ücretlere eklenir. Hesaplama ekranında tüm kalemleri doldurup "Senaryoyu hesapla" düğmesine basın.</p>
                <button type="button" className="btn btn--primary" onClick={onGoToCalculation}>Hesaplama ekranına git</button>
            </div>
        );
    }

    return (
        <div className="calculation-layout welfare-layout">
            {/* Oran ve yuvarlama, hesaplama ekranındaki parametre şeridi gibi kaydırınca üstte kalır. */}
            <StickyBar className="parameter-header welfare-bar">
                <div className="section-title">
                    <h2>Refah payı</h2>
                    {/* Kaç tarifeye ne kadar eklendiği, oranla birlikte üstte kalsın diye şeritte durur. */}
                    <p className="welfare-summary" aria-live="polite">
                        {allIncluded ? 'Hesaplama ekranındaki tüm uygulanacak ücretlere' : `${welfareRows.length} biniş türünden seçilen ${includedCount} tanesinin uygulanacak ücretine`} %{formatNumber(share)} refah payı eklenmiştir. Tutarlar TL cinsindendir.
                        <span className="print:hidden"> Refah payı eklenmeyecek biniş türünün işaretini kaldırın.</span>
                    </p>
                </div>
                <div className="parameter-choices">
                    <div className="choice">
                        <label className="field-label" htmlFor={`${id}-percent`}>Refah payı oranı</label>
                        <div className="control-affix welfare-percent">
                            <input id={`${id}-percent`} className="control" type="text" inputMode="decimal" autoComplete="off" placeholder="0" value={percent}
                                onChange={e => onPercentChange(e.target.value)} aria-invalid={!!percentError} aria-describedby={percentError ? `${id}-error` : undefined} />
                            <span className="affix" aria-hidden="true">%</span>
                        </div>
                    </div>
                    <div className="print:hidden">
                        <ChoiceGroup label="Yuvarlama" value={rounding} onChange={onRoundingChange} options={ROUNDING_OPTIONS} hint={ROUNDING_HINTS[rounding]} />
                    </div>
                </div>
            </StickyBar>

            {percentError && <p id={`${id}-error`} className="alert alert--danger welfare-error" role="alert"><AlertTriangle aria-hidden="true" />{percentError} Tablo refah payı olmadan gösteriliyor.</p>}

            <section className="panel tariff-comparison" aria-labelledby={`${id}-table`}>
                <div className="table-heading">
                    <div>
                        <h2 id={`${id}-table`}>Refah paylı ücretler</h2>
                    </div>
                    <div className="welfare-actions print:hidden">
                        <button type="button" onClick={exportXlsx} className="btn btn--secondary"><FileSpreadsheet aria-hidden="true" />Excel olarak indir</button>
                        <button type="button" onClick={() => window.print()} className="btn btn--primary"><Printer aria-hidden="true" />Yazdır</button>
                    </div>
                </div>
                {studentsIncluded.length > 0 && (
                    <p className="alert alert--warning welfare-warning" role="status">
                        <AlertTriangle aria-hidden="true" />
                        <span>
                            <strong>{studentsIncluded.map(r => r.name).join(' ve ')} için refah payı seçildi.</strong>{' '}
                            02.12.2026 tarihli Meclis kararına göre ilkokul ve lise öğrenci biniş ücreti, Eşel Mobil Sistemine göre hesaplanan tam biniş ücreti üzerinden %{STUDENT_DISCOUNTS.ilkokul_lise} indirimli; üniversite öğrenci kartı biniş ücreti ise aynı ücret üzerinden %{STUDENT_DISCOUNTS.uni_ogrenci} indirimli uygulanır. Bu tarifelere refah payını doğrudan eklemek karara uymayabilir. İşaretini kaldırırsanız ücret, tam bilete refah payı eklendiğinde karara göre otomatik hesaplanır.
                        </span>
                    </p>
                )}
                {/* Tablo başlığı mobilde gizlendiği için "tümü" seçimi tablonun üstünde durur. */}
                <label className="welfare-check welfare-all print:hidden">
                    <input type="checkbox" checked={allIncluded}
                        ref={el => { if (el) el.indeterminate = includedCount > 0 && !allIncluded; }}
                        onChange={e => onExcludedChange(e.target.checked ? [] : welfareRows.map(r => r.id))} />
                    Tüm biniş türlerine refah payı ekle
                </label>
                <p className="comparison-hint scroll-hint">Tüm ücretleri görmek için tabloyu sağa kaydırın.</p>
                <div className="comparison-scroll" tabIndex={0} role="region" aria-label="Refah paylı ücretler tablosu">
                    <table>
                        <thead><tr><th scope="col">Biniş türü</th><th scope="col">Uygulanacak ücret</th><th scope="col">Refah paylı ücret</th><th scope="col">Yuvarlanmış ücret</th><th scope="col">Fark</th></tr></thead>
                        <tbody>{welfareRows.map(r => {
                            const diff = r.final - r.newPrice;
                            const pct = r.newPrice ? (diff / r.newPrice) * 100 : 0;
                            return (
                                <tr key={r.id} className={r.mode === 'none' ? 'is-excluded' : r.mode === 'rule' ? 'is-rule' : undefined}>
                                    <th scope="row">
                                        <label className="welfare-check">
                                            <input type="checkbox" className="print:hidden" checked={r.included} onChange={e => toggleRow(r.id, e.target.checked)}
                                                aria-label={`${r.name} biniş türüne refah payı ekle`} />
                                            <span>
                                                {r.name}
                                                {r.note && <small className={r.mode === 'direct' ? 'is-warning' : undefined}>{r.note}</small>}
                                            </span>
                                        </label>
                                    </th>
                                    <td data-label="Uygulanacak ücret">{formatNumber(r.newPrice)}</td>
                                    <td data-label="Refah paylı ücret">{r.mode === 'none' ? '—' : formatNumber(r.raw)}</td>
                                    <td data-label="Yuvarlanmış ücret" className="applied-price">{formatNumber(r.final)}</td>
                                    <td data-label="Fark">{signed(diff)}<small>{pct >= 0 ? '+' : ''}%{formatNumber(pct)}</small></td>
                                </tr>
                            );
                        })}</tbody>
                    </table>
                </div>
                <p className="table-footnote">
                    Refah paylı ücret, uygulanacak ücretin refah payı oranı kadar artırılmış halidir; yuvarlanmış ücret bunun {rounding === 'half' ? 'en yakın 0,50 TL katına' : "tam TL'ye"} yuvarlanmış halidir.
                    Kart-43 dışındaki kartlarla biniş ücreti, tam biletin yuvarlanmış refah paylı ücretine EÜTS ek ücret tablosundaki tutar eklenerek bulunur.
                    Refah payı eklenmeyen biniş türleri uygulanacak ücrette kalır.
                    02.12.2026 tarihli Meclis kararı gereği ilkokul-lise öğrenci binişi tam biniş ücretinin %{STUDENT_DISCOUNTS.ilkokul_lise}, üniversite öğrenci binişi %{STUDENT_DISCOUNTS.uni_ogrenci} indirimlisi olarak uygulanır: tam bilete refah payı eklendiğinde bu iki ücret, tam biletin tablodaki refah paylı ücreti üzerinden otomatik hesaplanıp {rounding === 'half' ? 'en yakın 0,50 TL katına' : "tam TL'ye"} yuvarlanır.
                </p>
            </section>
        </div>
    );
}
