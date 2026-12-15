import ExcelJS from 'exceljs';
import {
  CATEGORIES,
  CURRENCIES,
  CURRENCY_LABELS,
  DEFAULT_BUDGET_USD,
  RESPONSABLE_HART,
  categoryColor,
  categoryLabel,
  type Currency,
  type Expense,
  type Lang,
} from './domain.ts';

const EVENT = 'IEEE HART 2026 · Travel Grant';
const VENUE = 'Universidad Mayor de San Andrés · La Paz, Bolivia · 2026';

export type HartTranslateFn = (
  texts: Iterable<string | null | undefined>,
) => Promise<(s: string | null | undefined) => string>;

export type HartReportOptions = {
  budget?: number;
  lang?: Lang;
  firmaPng?: Buffer | Uint8Array | null;
  translate?: HartTranslateFn;
};

const T = {
  es: {
    sheet: 'Rendición HART 2026',
    report: 'RENDICIÓN DE FONDOS',
    generated: 'Generado el',
    holder: 'DATOS DEL RESPONSABLE DE FONDOS',
    name: 'Nombre',
    role: 'Cargo',
    ci: 'N° de C.I.',
    member: 'N° de membresía IEEE',
    email: 'Correo electrónico',
    phone: 'N° de celular',
    assignedUsd: 'Monto total asignado (USD)',
    baseCurrency: 'Moneda base y conversión',
    baseCurrencyValue: 'USD (conversión registrada por gasto desde USD, EUR y BOB)',
    ratePolicy: 'Criterio de tipo de cambio',
    ratePolicyValue: 'ExchangeRate-API (diario) o tasa manual registrada al momento del gasto',
    summary: 'RESUMEN DE EJECUCIÓN',
    spentUsd: 'Total ejecutado (USD)',
    balUsd: 'Saldo disponible (USD)',
    pct: '% de ejecución',
    count: 'N° de gastos registrados',
    withReceipt: 'Con factura o recibo oficial',
    withAffidavit: 'Con declaración jurada (< USD 25)',
    apiRates: 'Gastos con tasa automática (API)',
    manualRates: 'Gastos con tasa manual',
    currenciesUsed: 'Monedas utilizadas',
    byCurrency: 'RESUMEN POR MONEDA Y TIPO DE CAMBIO',
    currency: 'Moneda',
    nItems: 'N° de gastos',
    origTotal: 'Total moneda original',
    avgRate: 'Tasa prom. (USD / u.)',
    usdTotal: 'Total (USD)',
    share: '% del total',
    rateSources: 'Origen de tasa',
    fixedUsd: 'Paridad fija 1:1',
    byCat: 'RESUMEN POR CATEGORÍA',
    cat: 'Categoría',
    catCurrencies: 'Monedas',
    detail: 'DETALLE DE GASTOS',
    cols: [
      'N°',
      'Fecha',
      'Categoría',
      'Proveedor',
      'Descripción / motivo',
      'Monto original',
      'Moneda',
      'Tipo de cambio (USD / u.)',
      'Origen y fecha de tasa',
      'Total (USD)',
      'Saldo (USD)',
      'Respaldo',
      'Comprobante',
    ],
    total: 'TOTAL',
    group: (n: number) => `${n} gasto${n === 1 ? '' : 's'}`,
    subtotal: 'Subtotal',
    noExpenses: 'No hay gastos registrados.',
    receiptDoc: 'Factura / recibo oficial',
    affidavitDoc: 'Declaración jurada (<$25)',
    viewPdf: 'Ver PDF',
    viewAffidavit: 'Ver declaración',
    rateApi: 'ExchangeRate-API',
    rateManual: 'Manual',
    usdParity: 'USD (1:1)',
    signTitle: 'FIRMA DEL RESPONSABLE',
    signHere: 'Firma digital',
    declaration:
      'Declaro que la información contenida en esta rendición es verdadera y que los gastos detallados fueron realizados ' +
      'exclusivamente para las actividades del programa IEEE HART 2026 (Travel Grant), con los comprobantes o declaraciones ' +
      'juradas adjuntos en cada registro y los tipos de cambio aplicados.',
    place: 'Lugar',
    placeValue: 'La Paz, Bolivia',
    date: 'Fecha',
    dateFmt: 'dd/mm/yyyy',
    file: 'Rendicion_IEEE_HART_2026.xlsx',
  },
  en: {
    sheet: 'HART Expense Report 2026',
    report: 'EXPENSE REPORT',
    generated: 'Generated on',
    holder: 'FUND HOLDER INFORMATION',
    name: 'Name',
    role: 'Position',
    ci: 'National ID No. (C.I.)',
    member: 'IEEE Membership No.',
    email: 'Email',
    phone: 'Mobile number',
    assignedUsd: 'Total allocated amount (USD)',
    baseCurrency: 'Base currency & conversion',
    baseCurrencyValue: 'USD (per-expense conversion recorded from USD, EUR, and BOB)',
    ratePolicy: 'Exchange rate basis',
    ratePolicyValue: 'ExchangeRate-API (daily) or manual rate recorded per expense',
    summary: 'EXECUTION SUMMARY',
    spentUsd: 'Total spent (USD)',
    balUsd: 'Available balance (USD)',
    pct: 'Execution rate',
    count: 'Expenses recorded',
    withReceipt: 'With official invoice or receipt',
    withAffidavit: 'With signed affidavit (< USD 25)',
    apiRates: 'Expenses using API rate',
    manualRates: 'Expenses using manual rate',
    currenciesUsed: 'Currencies used',
    byCurrency: 'SUMMARY BY CURRENCY & EXCHANGE RATE',
    currency: 'Currency',
    nItems: 'No. of expenses',
    origTotal: 'Original currency total',
    avgRate: 'Avg. rate (USD / unit)',
    usdTotal: 'Total (USD)',
    share: '% of total',
    rateSources: 'Rate source',
    fixedUsd: 'Fixed 1:1 parity',
    byCat: 'SUMMARY BY CATEGORY',
    cat: 'Category',
    catCurrencies: 'Currencies',
    detail: 'EXPENSE DETAIL',
    cols: [
      'No.',
      'Date',
      'Category',
      'Vendor',
      'Description / purpose',
      'Original amount',
      'Currency',
      'Exchange rate (USD / unit)',
      'Rate source & date',
      'Total (USD)',
      'Balance (USD)',
      'Support type',
      'Receipt',
    ],
    total: 'TOTAL',
    group: (n: number) => `${n} expense${n === 1 ? '' : 's'}`,
    subtotal: 'Subtotal',
    noExpenses: 'No expenses recorded.',
    receiptDoc: 'Official invoice / receipt',
    affidavitDoc: 'Signed affidavit (<$25)',
    viewPdf: 'View PDF',
    viewAffidavit: 'View affidavit',
    rateApi: 'ExchangeRate-API',
    rateManual: 'Manual',
    usdParity: 'USD (1:1)',
    signTitle: 'FUND HOLDER SIGNATURE',
    signHere: 'Digital signature',
    declaration:
      'I declare that the information in this report is true and that the expenses listed were incurred exclusively ' +
      'for the activities of the IEEE HART 2026 Travel Grant, with the supporting receipts or signed affidavits ' +
      'attached to each record and the exchange rates applied.',
    place: 'Place',
    placeValue: 'La Paz, Bolivia',
    date: 'Date',
    dateFmt: 'yyyy-mm-dd',
    file: 'Expense_Report_IEEE_HART_2026.xlsx',
  },
} as const;

export const hartReportFilename = (lang: Lang = 'es') => T[lang].file;

// Palette (ARGB) — matching STLC institutional style
const NAVY = 'FF0B2A45';
const BLUE = 'FF00629B';
const SOFT = 'FFEFF4F8';
const LINE = 'FFC9D4DE';
const MUTED = 'FF5F7489';
const WHITE = 'FFFFFFFF';
const MONEY = '#,##0.00';
const BALANCE = '#,##0.00;[Red]-#,##0.00';
const RATE_FMT = '0.00######';

const thin = { style: 'thin' as const, color: { argb: LINE } };
const medium = { style: 'medium' as const, color: { argb: BLUE } };
const allThin = { top: thin, left: thin, bottom: thin, right: thin };

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function categoryArgb(value: string, amount = 1): string {
  const hex = categoryColor(value).replace('#', '');
  const mix = (i: number) => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * amount);
  return 'FF' + [0, 2, 4].map((i) => mix(i).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function toDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatRateDate(iso: string | null, lang: Lang): string {
  if (!iso) return '';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso.slice(0, 10);
  const [, y, mo, d] = m;
  return lang === 'es' ? `${d}/${mo}/${y}` : `${y}-${mo}-${d}`;
}

function formatRateSource(e: Expense, lang: Lang): string {
  const t = T[lang];
  if (e.original_currency === 'USD') return t.usdParity;
  const source = e.rate_source === 'api' ? t.rateApi : t.rateManual;
  const dateStr = formatRateDate(e.rate_date, lang);
  return dateStr ? `${source} · ${dateStr}` : source;
}

function isValidPng(bytes: Buffer | Uint8Array | null | undefined): bytes is Uint8Array {
  return Boolean(
    bytes &&
      bytes.byteLength > 24 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47,
  );
}

function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16, false), height: view.getUint32(20, false) };
}

export async function buildHartReport(
  expenses: Expense[],
  origin: string,
  budgetOrOptions: number | HartReportOptions = DEFAULT_BUDGET_USD,
): Promise<Buffer> {
  const opts: HartReportOptions =
    typeof budgetOrOptions === 'number' ? { budget: budgetOrOptions } : budgetOrOptions;
  const budget =
    typeof opts.budget === 'number' && Number.isFinite(opts.budget) && opts.budget > 0
      ? opts.budget
      : DEFAULT_BUDGET_USD;
  const lang: Lang = opts.lang === 'en' ? 'en' : 'es';
  const t = T[lang];

  // When exporting in English, translate every free-text field entered in Spanish
  // (vendor, description, and any custom/unknown category label).
  const tr =
    lang === 'en' && opts.translate
      ? await opts.translate(
          expenses.flatMap((e) => [
            e.proveedor,
            e.descripcion,
            CATEGORIES.some(([id]) => id === e.categoria) ? null : e.categoria,
          ]),
        )
      : (s: string | null | undefined) => s ?? '';

  const catLabel = (key: string) => {
    const label = categoryLabel(key, lang);
    return lang === 'en' && !CATEGORIES.some(([id]) => id === key) ? tr(label) : label;
  };
  const textVal = (s: string | null | undefined) => (lang === 'en' ? tr(s) : (s ?? ''));

  const wb = new ExcelJS.Workbook();
  wb.creator = RESPONSABLE_HART.nombre;
  wb.created = new Date();
  const ws = wb.addWorksheet(t.sheet, {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
    headerFooter: { oddFooter: `&L${EVENT}&R&P / &N` },
    views: [{ showGridLines: false }],
  });
  // Columns A..M (13 columns)
  ws.columns = [6, 12, 24, 24, 34, 14, 10, 16, 22, 14, 14, 22, 15].map((width) => ({ width }));

  const totalUsd = round2(expenses.reduce((sum, e) => sum + Number(e.amount_usd), 0));
  const saldoFinal = round2(budget - totalUsd);
  const withReceipt = expenses.filter((e) => e.has_receipt).length;
  const withoutReceipt = expenses.length - withReceipt;
  const apiRateCount = expenses.filter((e) => e.rate_source === 'api').length;
  const manualRateCount = expenses.length - apiRateCount;
  const usedCurrencies = CURRENCIES.filter((c) => expenses.some((e) => e.original_currency === c));

  const outline = (r1: number, c1: number, r2: number, c2: number, edge: Partial<ExcelJS.Border>) => {
    for (let row = r1; row <= r2; row++) {
      for (let col = c1; col <= c2; col++) {
        const cell = ws.getRow(row).getCell(col);
        const b: Partial<ExcelJS.Borders> = { ...(cell.border ?? {}) };
        if (row === r1) b.top = edge;
        if (row === r2) b.bottom = edge;
        if (col === c1) b.left = edge;
        if (col === c2) b.right = edge;
        cell.border = b;
      }
    }
  };

  const sectionBar = (row: number, text: string, from = 'A', to = 'M') => {
    ws.mergeCells(`${from}${row}:${to}${row}`);
    const c = ws.getCell(`${from}${row}`);
    c.value = text;
    c.font = { bold: true, size: 10, color: { argb: WHITE } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BLUE } };
    c.alignment = { vertical: 'middle', indent: 1 };
    ws.getRow(row).height = 20;
  };

  // ── Encabezado ──────────────────────────────────────────────
  ws.mergeCells('A1:M1');
  Object.assign(ws.getCell('A1'), {
    value: EVENT,
    font: { bold: true, size: 16, color: { argb: WHITE } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } },
    alignment: { vertical: 'middle', indent: 1 },
  });
  ws.getRow(1).height = 30;
  ws.mergeCells('A2:M2');
  Object.assign(ws.getCell('A2'), {
    value: VENUE,
    font: { size: 10, color: { argb: WHITE } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } },
    alignment: { vertical: 'middle', indent: 1 },
  });
  ws.mergeCells('A3:M3');
  const generated = new Intl.DateTimeFormat(lang === 'es' ? 'es-BO' : 'en-US', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'America/La_Paz',
  }).format(new Date());
  Object.assign(ws.getCell('A3'), {
    value: `${t.report}  ·  ${t.generated} ${generated}`,
    font: { bold: true, size: 9, color: { argb: 'FFB8C7D6' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } },
    alignment: { vertical: 'middle', indent: 1 },
  });
  ws.getRow(3).height = 18;

  // ── Carimbo: responsable (A–F) + resumen (G–M) ─────────────
  let r = 5;
  sectionBar(r, t.holder, 'A', 'F');
  sectionBar(r, t.summary, 'G', 'M');
  r++;

  const holderRole = lang === 'en' ? RESPONSABLE_HART.cargoEn : RESPONSABLE_HART.cargoEs;
  const holder: [string, string | number, string?][] = [
    [t.name, RESPONSABLE_HART.nombre],
    [t.role, holderRole],
    [t.ci, Number(RESPONSABLE_HART.ci), '0'],
    [t.member, Number(RESPONSABLE_HART.membresiaIeee), '0'],
    [t.email, RESPONSABLE_HART.correo],
    [t.phone, RESPONSABLE_HART.celular],
    [t.assignedUsd, budget, MONEY],
    [t.baseCurrency, t.baseCurrencyValue],
    [t.ratePolicy, t.ratePolicyValue],
  ];
  const stampTop = r;
  const budgetRow = stampTop + 6; // D12
  const budgetRef = `$D$${budgetRow}`;
  const spentSummaryRow = stampTop; // J6
  const balSummaryRow = stampTop + 1; // J7
  const pctSummaryRow = stampTop + 2; // J8

  const summary: [string, ExcelJS.CellValue, string?][] = [
    [t.spentUsd, totalUsd, MONEY],
    [t.balUsd, { formula: `${budgetRef}-J${spentSummaryRow}`, result: saldoFinal }, BALANCE],
    [t.pct, { formula: `IF(${budgetRef}>0,J${spentSummaryRow}/${budgetRef},0)`, result: budget ? totalUsd / budget : 0 }, '0.0%'],
    [t.count, expenses.length, '0'],
    [t.withReceipt, withReceipt, '0'],
    [t.withAffidavit, withoutReceipt, '0'],
    [t.apiRates, apiRateCount, '0'],
    [t.manualRates, manualRateCount, '0'],
    [t.currenciesUsed, usedCurrencies.length ? usedCurrencies.join(', ') : '—'],
  ];

  holder.forEach(([label, value, fmt], i) => {
    const row = r + i;
    ws.mergeCells(`A${row}:C${row}`);
    ws.mergeCells(`D${row}:F${row}`);
    const l = ws.getCell(`A${row}`);
    l.value = label;
    l.font = { bold: true, size: 9, color: { argb: MUTED } };
    l.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT } };
    l.alignment = { vertical: 'middle', indent: 1 };
    const v = ws.getCell(`D${row}`);
    v.value = value;
    v.font = { size: 10, bold: i === 0 || i === 6, color: { argb: 'FF14283E' } };
    v.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
    if (fmt) v.numFmt = fmt;
    ws.getRow(row).height = i === 1 ? 30 : i >= 7 ? 26 : 18;
    for (const col of ['A', 'B', 'C', 'D', 'E', 'F']) ws.getCell(`${col}${row}`).border = allThin;
  });
  summary.forEach(([label, value, fmt], i) => {
    const row = r + i;
    ws.mergeCells(`G${row}:I${row}`);
    ws.mergeCells(`J${row}:M${row}`);
    const l = ws.getCell(`G${row}`);
    l.value = label;
    l.font = { bold: true, size: 9, color: { argb: MUTED } };
    l.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT } };
    l.alignment = { vertical: 'middle', indent: 1 };
    const v = ws.getCell(`J${row}`);
    v.value = value;
    if (fmt) v.numFmt = fmt;
    v.font = { size: 10, bold: i < 3, color: { argb: 'FF14283E' } };
    v.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };
    for (const col of ['G', 'H', 'I', 'J', 'K', 'L', 'M']) ws.getCell(`${col}${row}`).border = allThin;
  });

  const stampBottom = r + holder.length - 1;
  outline(stampTop, 1, stampBottom, 13, medium);
  r = stampBottom + 2;

  // ── Resumen por moneda y tipo de cambio ────────────────────
  sectionBar(r, t.byCurrency);
  r++;
  const currHeader = ws.getRow(r);
  ws.mergeCells(`A${r}:E${r}`);
  ws.mergeCells(`G${r}:H${r}`);
  ws.mergeCells(`L${r}:M${r}`);
  currHeader.getCell(1).value = t.currency;
  currHeader.getCell(6).value = t.nItems;
  currHeader.getCell(7).value = t.origTotal;
  currHeader.getCell(9).value = t.avgRate;
  currHeader.getCell(10).value = t.usdTotal;
  currHeader.getCell(11).value = t.share;
  currHeader.getCell(12).value = t.rateSources;
  styleHeaderRow(currHeader, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  currHeader.height = 22;
  r++;

  const currFirst = r;
  for (const currency of CURRENCIES) {
    const items = expenses.filter((e) => e.original_currency === currency);
    const origSum = round2(items.reduce((s, e) => s + Number(e.original_amount), 0));
    const usdSum = round2(items.reduce((s, e) => s + Number(e.amount_usd), 0));
    const apiCount = items.filter((e) => e.rate_source === 'api').length;
    const manCount = items.length - apiCount;
    const rateSummary =
      items.length === 0
        ? '—'
        : currency === 'USD'
          ? t.fixedUsd
          : [apiCount ? `${apiCount} API` : '', manCount ? `${manCount} ${t.rateManual}` : '']
              .filter(Boolean)
              .join(' · ');

    const row = ws.getRow(r);
    ws.mergeCells(`A${r}:E${r}`);
    ws.mergeCells(`G${r}:H${r}`);
    ws.mergeCells(`L${r}:M${r}`);
    row.getCell(1).value = CURRENCY_LABELS[lang][currency];
    row.getCell(6).value = items.length;
    row.getCell(7).value = origSum;
    row.getCell(7).numFmt = MONEY;
    if (items.length > 0 && origSum > 0) {
      row.getCell(9).value = currency === 'USD' ? 1 : Number((usdSum / origSum).toFixed(6));
      row.getCell(9).numFmt = RATE_FMT;
    } else {
      row.getCell(9).value = '—';
    }
    row.getCell(10).value = usdSum;
    row.getCell(10).numFmt = MONEY;
    row.getCell(11).value = totalUsd ? usdSum / totalUsd : 0;
    row.getCell(11).numFmt = '0.0%';
    row.getCell(12).value = rateSummary;
    styleBodyRow(row, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], (r - currFirst) % 2 === 1);
    row.getCell(1).alignment = { vertical: 'middle', indent: 1 };
    row.getCell(6).alignment = { vertical: 'middle', horizontal: 'center' };
    row.getCell(7).alignment = { vertical: 'middle', horizontal: 'right' };
    row.getCell(9).alignment = { vertical: 'middle', horizontal: items.length > 0 ? 'right' : 'center' };
    row.getCell(10).alignment = { vertical: 'middle', horizontal: 'right' };
    row.getCell(11).alignment = { vertical: 'middle', horizontal: 'right' };
    row.getCell(12).alignment = { vertical: 'middle', horizontal: 'center' };
    row.height = 19;
    r++;
  }
  const currTotal = ws.getRow(r);
  ws.mergeCells(`A${r}:E${r}`);
  ws.mergeCells(`G${r}:H${r}`);
  ws.mergeCells(`L${r}:M${r}`);
  currTotal.getCell(1).value = t.total;
  currTotal.getCell(6).value = { formula: `SUM(F${currFirst}:F${r - 1})`, result: expenses.length };
  currTotal.getCell(7).value = '—';
  currTotal.getCell(9).value = '—';
  currTotal.getCell(10).value = { formula: `SUM(J${currFirst}:J${r - 1})`, result: totalUsd };
  currTotal.getCell(10).numFmt = MONEY;
  currTotal.getCell(11).value = totalUsd ? 1 : 0;
  currTotal.getCell(11).numFmt = '0.0%';
  currTotal.getCell(12).value = '';
  styleTotalRow(currTotal, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  currTotal.getCell(6).alignment = { vertical: 'middle', horizontal: 'center' };
  currTotal.getCell(7).alignment = { vertical: 'middle', horizontal: 'center' };
  currTotal.getCell(9).alignment = { vertical: 'middle', horizontal: 'center' };
  r += 2;

  // ── Resumen por categoría ──────────────────────────────────
  sectionBar(r, t.byCat);
  r++;
  const catHeader = ws.getRow(r);
  ws.mergeCells(`A${r}:G${r}`);
  ws.mergeCells(`K${r}:M${r}`);
  catHeader.getCell(1).value = t.cat;
  catHeader.getCell(8).value = t.nItems;
  catHeader.getCell(9).value = t.share;
  catHeader.getCell(10).value = t.usdTotal;
  catHeader.getCell(11).value = t.catCurrencies;
  styleHeaderRow(catHeader, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  catHeader.height = 22;
  r++;

  const catFirst = r;
  for (const [id] of CATEGORIES) {
    const items = expenses.filter((e) => e.categoria === id);
    const usd = round2(items.reduce((s, e) => s + Number(e.amount_usd), 0));
    const itemCurrs = CURRENCIES.filter((c) => items.some((e) => e.original_currency === c));
    const row = ws.getRow(r);
    ws.mergeCells(`A${r}:G${r}`);
    ws.mergeCells(`K${r}:M${r}`);
    row.getCell(1).value = catLabel(id);
    row.getCell(8).value = items.length;
    row.getCell(9).value = totalUsd ? usd / totalUsd : 0;
    row.getCell(9).numFmt = '0.0%';
    row.getCell(10).value = usd;
    row.getCell(10).numFmt = MONEY;
    row.getCell(11).value = itemCurrs.length ? itemCurrs.join(', ') : '—';
    styleBodyRow(row, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], (r - catFirst) % 2 === 1);
    row.getCell(1).alignment = { vertical: 'middle', indent: 1 };
    row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: categoryArgb(id, 0.22) } };
    row.getCell(1).border = { ...allThin, left: { style: 'thick', color: { argb: categoryArgb(id) } } };
    row.getCell(8).alignment = { vertical: 'middle', horizontal: 'center' };
    row.getCell(9).alignment = { vertical: 'middle', horizontal: 'right' };
    row.getCell(10).alignment = { vertical: 'middle', horizontal: 'right' };
    row.getCell(11).alignment = { vertical: 'middle', horizontal: 'center' };
    row.height = 19;
    r++;
  }
  const catTotal = ws.getRow(r);
  ws.mergeCells(`A${r}:G${r}`);
  ws.mergeCells(`K${r}:M${r}`);
  catTotal.getCell(1).value = t.total;
  catTotal.getCell(8).value = { formula: `SUM(H${catFirst}:H${r - 1})`, result: expenses.length };
  catTotal.getCell(9).value = totalUsd ? 1 : 0;
  catTotal.getCell(9).numFmt = '0.0%';
  catTotal.getCell(10).value = { formula: `SUM(J${catFirst}:J${r - 1})`, result: totalUsd };
  catTotal.getCell(10).numFmt = MONEY;
  catTotal.getCell(11).value = usedCurrencies.length ? usedCurrencies.join(', ') : '—';
  styleTotalRow(catTotal, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  catTotal.getCell(8).alignment = { vertical: 'middle', horizontal: 'center' };
  catTotal.getCell(11).alignment = { vertical: 'middle', horizontal: 'center' };
  r += 2;

  // ── Detalle de gastos ──────────────────────────────────────
  sectionBar(r, t.detail);
  r++;
  const head = ws.getRow(r);
  t.cols.forEach((h, i) => (head.getCell(i + 1).value = h));
  styleHeaderRow(head, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  head.height = 26;
  r++;

  const detFirst = r;
  if (expenses.length === 0) {
    ws.mergeCells(`A${r}:M${r}`);
    ws.getCell(`A${r}`).value = t.noExpenses;
    ws.getCell(`A${r}`).font = { italic: true, color: { argb: MUTED } };
    ws.getCell(`A${r}`).alignment = { vertical: 'middle', indent: 1 };
    ws.getRow(r).height = 22;
    r++;
  }

  const catOrder = (v: string) => {
    const idx = CATEGORIES.findIndex(([id]) => id === v);
    return idx === -1 ? CATEGORIES.length : idx;
  };
  const ordered = [...expenses].sort((a, b) => {
    const byCat = catOrder(a.categoria) - catOrder(b.categoria);
    if (byCat !== 0) return byCat;
    const byDate = a.fecha.localeCompare(b.fecha);
    return byDate !== 0 ? byDate : (a.created_at ?? '').localeCompare(b.created_at ?? '');
  });

  const groups: Expense[][] = [];
  for (const e of ordered) {
    const last = groups[groups.length - 1];
    if (last && last[0].categoria === e.categoria) last.push(e);
    else groups.push([e]);
  }

  let n = 0;
  let runningUsd = budget;
  let prevSaldoRef = '';
  for (const group of groups) {
    const cat = group[0].categoria;
    const soft = categoryArgb(cat, 0.22);
    const strong = categoryArgb(cat);
    const sep = ws.getRow(r);
    const first = r + 1;
    const last = r + group.length;
    const groupUsd = round2(group.reduce((s, e) => s + Number(e.amount_usd), 0));

    ws.mergeCells(`A${r}:I${r}`);
    sep.getCell(1).value = `${catLabel(cat).toUpperCase()}   ·   ${t.group(group.length)}`;
    sep.getCell(10).value = { formula: `SUBTOTAL(9,J${first}:J${last})`, result: groupUsd };
    sep.getCell(12).value = t.subtotal;
    for (let c = 1; c <= 13; c++) {
      const cell = sep.getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: soft } };
      cell.font = { bold: true, size: 9, color: { argb: 'FF14283E' } };
      cell.border = {
        top: { style: 'thin', color: { argb: strong } },
        bottom: { style: 'thin', color: { argb: strong } },
      };
    }
    sep.getCell(1).border = { ...sep.getCell(1).border, left: { style: 'thick', color: { argb: strong } } };
    sep.getCell(13).border = { ...sep.getCell(13).border, right: thin };
    sep.getCell(1).alignment = { vertical: 'middle', indent: 1 };
    sep.getCell(10).numFmt = MONEY;
    sep.getCell(10).alignment = { vertical: 'middle', horizontal: 'right' };
    sep.getCell(12).font = { size: 8, color: { argb: MUTED }, italic: true };
    sep.getCell(12).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    sep.height = 20;
    r++;

    group.forEach((e, gi) => {
      const i = n++;
      const row = ws.getRow(r);
      const orig = Number(e.original_amount);
      const rate = Number(e.exchange_rate);
      const usd = Number(e.amount_usd);
      runningUsd = round2(runningUsd - usd);
      const supportText = e.has_receipt
        ? t.receiptDoc
        : e.signer_name
          ? `${t.affidavitDoc} · ${e.signer_name}`
          : t.affidavitDoc;

      row.values = [
        i + 1,
        toDate(e.fecha),
        catLabel(e.categoria),
        textVal(e.proveedor),
        textVal(e.descripcion),
        orig,
        e.original_currency as Currency,
        rate,
        formatRateSource(e, lang),
        usd,
        { formula: `${prevSaldoRef ? prevSaldoRef : budgetRef}-J${r}`, result: runningUsd },
        supportText,
        { text: e.has_receipt ? t.viewPdf : t.viewAffidavit, hyperlink: `${origin}/api/hart/comprobantes/${e.id}` },
      ];
      row.getCell(2).numFmt = t.dateFmt;
      row.getCell(6).numFmt = MONEY;
      row.getCell(8).numFmt = RATE_FMT;
      row.getCell(10).numFmt = MONEY;
      row.getCell(11).numFmt = BALANCE;
      styleBodyRow(row, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], gi % 2 === 1);
      row.getCell(1).border = { ...allThin, left: { style: 'thick', color: { argb: strong } } };
      for (const c of [3, 4, 5, 9, 12]) row.getCell(c).alignment = { vertical: 'top', wrapText: true };
      row.getCell(1).alignment = { vertical: 'top', horizontal: 'center' };
      row.getCell(2).alignment = { vertical: 'top', horizontal: 'center' };
      row.getCell(6).alignment = { vertical: 'top', horizontal: 'right' };
      row.getCell(7).alignment = { vertical: 'top', horizontal: 'center' };
      row.getCell(7).font = { size: 9, bold: true, color: { argb: 'FF14283E' } };
      row.getCell(8).alignment = { vertical: 'top', horizontal: 'right' };
      row.getCell(10).alignment = { vertical: 'top', horizontal: 'right' };
      row.getCell(10).font = { size: 9, bold: true, color: { argb: 'FF14283E' } };
      row.getCell(11).alignment = { vertical: 'top', horizontal: 'right' };
      row.getCell(11).font = { size: 9, color: { argb: 'FF14283E' } };
      row.getCell(13).alignment = { vertical: 'top', horizontal: 'center' };
      row.getCell(13).font = { color: { argb: BLUE }, underline: true, size: 9 };
      prevSaldoRef = `K${r}`;
      r++;
    });
  }

  const detTotalRow = r;
  const detTotal = ws.getRow(detTotalRow);
  ws.mergeCells(`A${detTotalRow}:I${detTotalRow}`);
  detTotal.getCell(1).value = t.total;
  detTotal.getCell(10).value = {
    formula: `SUBTOTAL(9,J${detFirst}:J${Math.max(detFirst, detTotalRow - 1)})`,
    result: totalUsd,
  };
  detTotal.getCell(10).numFmt = MONEY;
  detTotal.getCell(11).value = prevSaldoRef
    ? { formula: prevSaldoRef, result: saldoFinal }
    : { formula: budgetRef, result: budget };
  detTotal.getCell(11).numFmt = BALANCE;
  styleTotalRow(detTotal, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  ws.autoFilter = {
    from: { row: detFirst - 1, column: 1 },
    to: { row: Math.max(detFirst, detTotalRow - 1), column: 13 },
  };

  // Link top execution summary spent USD cell directly to the detail grand total
  ws.getCell(`J${spentSummaryRow}`).value = { formula: `J${detTotalRow}`, result: totalUsd };
  ws.getCell(`J${balSummaryRow}`).value = { formula: `${budgetRef}-J${spentSummaryRow}`, result: saldoFinal };
  ws.getCell(`J${pctSummaryRow}`).value = {
    formula: `IF(${budgetRef}>0,J${spentSummaryRow}/${budgetRef},0)`,
    result: budget ? totalUsd / budget : 0,
  };

  r += 3;

  // ── Carimbo de firma ───────────────────────────────────────
  const signTop = r;
  sectionBar(r, t.signTitle);
  r++;
  const boxRows = 6;
  const boxTop = r;
  ws.mergeCells(`A${r}:E${r + boxRows - 1}`);
  Object.assign(ws.getCell(`A${r}`), {
    value: t.declaration,
    font: { size: 9, italic: true, color: { argb: 'FF14283E' } },
    alignment: { vertical: 'middle', wrapText: true, indent: 1 },
  });
  ws.mergeCells(`F${r}:M${r + boxRows - 2}`);
  ws.getCell(`F${r}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFBFCFE' } };
  ws.mergeCells(`F${r + boxRows - 1}:M${r + boxRows - 1}`);
  Object.assign(ws.getCell(`F${r + boxRows - 1}`), {
    value: t.signHere,
    font: { size: 8, color: { argb: MUTED } },
    alignment: { vertical: 'middle', horizontal: 'center' },
  });
  for (let i = 0; i < boxRows; i++) ws.getRow(r + i).height = i === boxRows - 1 ? 16 : 20;
  outline(boxTop, 6, boxTop + boxRows - 1, 13, thin);
  // Signature line across H–K (cols 8..11)
  for (let col = 8; col <= 11; col++) {
    const c = ws.getRow(boxTop + boxRows - 2).getCell(col);
    c.border = { ...(c.border ?? {}), bottom: { style: 'thin', color: { argb: 'FF14283E' } } };
  }
  if (isValidPng(opts.firmaPng)) {
    const { width, height } = pngSize(opts.firmaPng);
    if (width > 0 && height > 0) {
      const EMU_PX = 9525;
      const colPx = (c: number) => Math.round(7 * (ws.getColumn(c).width ?? 10) + 5);
      const linePx = colPx(8) + colPx(9) + colPx(10) + colPx(11); // H + I + J + K
      let h = 72;
      let w = Math.round((width / height) * h);
      if (w > linePx - 16) {
        w = Math.max(24, linePx - 16);
        h = Math.max(16, Math.round((height / width) * w));
      }
      const imageId = wb.addImage({
        buffer: Buffer.from(opts.firmaPng) as unknown as ExcelJS.Buffer,
        extension: 'png',
      });
      const lineRow0 = boxTop + boxRows - 2;
      ws.addImage(imageId, {
        tl: {
          nativeCol: 7,
          nativeColOff: Math.max(0, Math.round((linePx - w) / 2)) * EMU_PX,
          nativeRow: lineRow0 - 3,
          nativeRowOff: Math.round(0.33 * 20 * 12700),
        } as unknown as ExcelJS.Anchor,
        ext: { width: w, height: h },
        editAs: 'oneCell',
      });
    }
  }
  r += boxRows;

  const signRows: [string, string | number][] = [
    [t.name, RESPONSABLE_HART.nombre],
    [t.role, holderRole],
    [t.ci, Number(RESPONSABLE_HART.ci)],
    [t.member, Number(RESPONSABLE_HART.membresiaIeee)],
    [t.place, t.placeValue],
    [t.date, ''],
  ];
  signRows.forEach(([label, value], i) => {
    const row = r + i;
    ws.mergeCells(`A${row}:C${row}`);
    ws.mergeCells(`D${row}:M${row}`);
    Object.assign(ws.getCell(`A${row}`), {
      value: label,
      font: { bold: true, size: 9, color: { argb: MUTED } },
      fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT } },
      alignment: { vertical: 'middle', indent: 1 },
    });
    Object.assign(ws.getCell(`D${row}`), {
      value,
      font: { size: 10, bold: i === 0 },
      numFmt: '0',
      alignment: { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 },
    });
    ws.getRow(row).height = i === 1 ? 28 : 18;
  });
  const signBottom = r + signRows.length - 1;

  for (let row = boxTop + boxRows; row <= signBottom; row++) {
    for (let col = 1; col <= 13; col++) ws.getRow(row).getCell(col).border = allThin;
  }
  outline(signTop + 1, 1, signBottom, 13, medium);

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

function styleHeaderRow(row: ExcelJS.Row, cols: number[]) {
  for (const c of cols) {
    const cell = row.getCell(c);
    cell.font = { bold: true, size: 9, color: { argb: WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = allThin;
  }
}

function styleBodyRow(row: ExcelJS.Row, cols: number[], zebra: boolean) {
  for (const c of cols) {
    const cell = row.getCell(c);
    cell.font = { size: 9, ...(cell.font ?? {}) };
    cell.border = allThin;
    if (zebra) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF7FAFC' } };
  }
}

function styleTotalRow(row: ExcelJS.Row, cols: number[]) {
  for (const c of cols) {
    const cell = row.getCell(c);
    cell.font = { bold: true, size: 10, color: { argb: NAVY } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCE8F2' } };
    cell.border = { ...allThin, top: medium, bottom: medium };
  }
  row.getCell(1).alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };
  row.height = 20;
}
