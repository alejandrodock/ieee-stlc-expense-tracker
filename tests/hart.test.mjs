import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { PDFDocument, PDFName } from 'pdf-lib';
import ExcelJS from 'exceljs';
import { validateExpense, convertedUsd } from '../hart-registro-fondos-ieee/src/domain.ts';
import { buildHartPdf, rebuildHartReceiptPdf } from '../hart-registro-fondos-ieee/src/pdf.ts';
import { buildHartReport, hartReportFilename } from '../hart-registro-fondos-ieee/src/report.ts';

function crc32(bytes) { let crc = -1; for (const b of bytes) { crc ^= b; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); } return (crc ^ -1) >>> 0; }
function chunk(type, bytes) { const body = Buffer.concat([Buffer.from(type), bytes]); const size = Buffer.alloc(4); size.writeUInt32BE(bytes.length); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body)); return Buffer.concat([size, body, crc]); }
export function signaturePng() {
  const header = Buffer.alloc(13); header.writeUInt32BE(200, 0); header.writeUInt32BE(80, 4); header[8] = 8; header[9] = 6;
  const pixels = Buffer.alloc(80 * (1 + 200 * 4));
  for (let y = 0; y < 80; y++) for (let x = 0; x < 200; x++) { const i = y * 801 + 1 + x * 4; if (Math.abs(y - (40 + 20 * Math.sin(x / 15))) < 2) { pixels[i] = 20; pixels[i + 1] = 30; pixels[i + 2] = 50; pixels[i + 3] = 255; } }
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}
const base = () => ({ id: '623ca6f5-70ca-4fa7-95a0-41aec20238cc', fecha: '2026-11-13', categoria: 'alimentacion', proveedor: 'Proveedor de prueba', descripcion: 'Alimentación durante viaje HART', original_amount: 18, original_currency: 'USD', exchange_rate: 1, has_receipt: false, signer_name: 'Ivan Alejandro Mendoza Mendoza', rate_source: 'manual', rate_date: null });

test('USD 18 without receipt uses stored digital signature (like STLC) and produces an affidavit with embedded image', async () => {
  const expense = validateExpense({ ...base(), signer_name: '' });
  assert.equal(expense.amount_usd, 18);
  assert.equal(expense.signer_name, 'Ivan Alejandro Mendoza Mendoza');
  const pdf = await PDFDocument.load(await buildHartPdf(expense, undefined, { firmaPng: signaturePng() }));
  assert.equal(pdf.getSubject(), 'IEEE Expense Affidavit');
  assert.equal(pdf.getPageCount(), 1);
  assert.ok(pdf.getPage(0).node.Resources().lookup(PDFName.of('XObject')).keys().length > 0);
  // Still generates valid affidavit when no stored signature is configured
  const pdfNoSig = await PDFDocument.load(await buildHartPdf(expense));
  assert.equal(pdfNoSig.getSubject(), 'IEEE Expense Affidavit');
  assert.equal(pdfNoSig.getPageCount(), 1);
  // Rejects malformed signature strings if provided
  assert.throws(() => validateExpense({ ...base(), signature: 'not-a-png' }), /firma/i);
});
test('25 USD boundary, including rounding from other currencies, cannot bypass receipts', () => {
  assert.equal(validateExpense({ ...base(), original_amount: 24.99 }).amount_usd, 24.99);
  for (const original_amount of [25, 25.01, 100]) assert.throws(() => validateExpense({ ...base(), original_amount }), /comprobante|factura/);
  assert.throws(() => validateExpense({ ...base(), original_currency: 'EUR', original_amount: 22.72, exchange_rate: 1.1002 }), /factura/);
  assert.equal(convertedUsd(22.72, 1.1002), 25);
});
test('EUR and BOB amounts convert to USD; client totals do not override calculated totals', () => {
  assert.equal(validateExpense({ ...base(), original_currency: 'EUR', original_amount: 10, exchange_rate: 1.15, amount_usd: 1 }).amount_usd, 11.5);
  assert.equal(validateExpense({ ...base(), original_currency: 'BOB', original_amount: 100, exchange_rate: 0.14 }).amount_usd, 14);
  assert.throws(() => validateExpense({ ...base(), exchange_rate: 0.1 }), /USD/);
  assert.throws(() => validateExpense({ ...base(), original_currency: 'GBP' }), /Moneda/);
  assert.throws(() => validateExpense({ ...base(), project_id: 'STLC' }), /Proyecto/);
  assert.throws(() => validateExpense({ ...base(), original_amount: 0.001 }), /Monto/);
  assert.throws(() => validateExpense({ ...base(), fecha: '2026-02-30' }), /Fecha/);
  assert.throws(() => validateExpense({ ...base(), original_currency: 'EUR', exchange_rate: NaN }), /cambio/);
});
test('receipt is mandatory at the PDF generation boundary; valid PDFs keep their original pages', async () => {
  const expense = validateExpense({ ...base(), has_receipt: true, original_amount: 100 });
  await assert.rejects(buildHartPdf(expense), /comprobante/);
  const original = await PDFDocument.create(); original.addPage(); original.addPage();
  const pdf = await PDFDocument.load(await buildHartPdf(expense, { bytes: await original.save(), mime: 'application/pdf' }));
  assert.equal(pdf.getPageCount(), 3);
  await assert.rejects(buildHartPdf(expense, { bytes: new Uint8Array([1,2,3]), mime: 'application/pdf' }));
});
test('Excel (ES) includes STLC-style layout, currency conversion summary, running balance, receipt links, and digital signature', async () => {
  const eurExpense = {
    ...validateExpense({
      ...base(),
      categoria: 'vuelos',
      proveedor: 'Aerolínea Iberia',
      descripcion: 'Pasaje aéreo internacional ida y vuelta',
      original_currency: 'EUR',
      original_amount: 100,
      exchange_rate: 1.15,
      has_receipt: true,
      rate_source: 'api',
      rate_date: '2026-11-13T00:00:00Z',
    }),
    project_id: 'HART',
    pdf_url: '/ignored',
    created_at: '2026-11-13T10:00:00Z',
  };
  const bobExpense = {
    ...validateExpense({
      ...base(),
      id: '623ca6f5-70ca-4fa7-95a0-41aec20238cd',
      fecha: '2026-11-14',
      categoria: 'alimentacion',
      proveedor: 'Restaurante aeropuerto',
      descripcion: 'Almuerzo durante escala',
      original_currency: 'BOB',
      original_amount: 100,
      exchange_rate: 0.14,
      has_receipt: false,
      signer_name: 'Ivan Mendoza',
      rate_source: 'manual',
      rate_date: null,
    }),
    project_id: 'HART',
    pdf_url: '/ignored',
    created_at: '2026-11-14T12:00:00Z',
  };

  assert.equal(hartReportFilename('es'), 'Rendicion_IEEE_HART_2026.xlsx');
  assert.equal(hartReportFilename('en'), 'Expense_Report_IEEE_HART_2026.xlsx');

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await buildHartReport([eurExpense, bobExpense], 'https://example.test', {
    budget: 9000,
    lang: 'es',
    firmaPng: signaturePng(),
  }));
  const ws = wb.getWorksheet('Rendición HART 2026');
  assert.ok(ws, 'Spanish worksheet should exist');
  assert.equal(ws.getCell('D12').value, 9000);
  assert.equal(ws.getCell('J6').value.result, 129);
  assert.equal(ws.getCell('J7').value.result, 8871);
  assert.equal(ws.getCell('J14').value, 'EUR, BOB');
  // Digital signature image embedded in workbook
  assert.equal(ws.getImages().length, 1);

  // Locate the EUR expense row inside DETALLE DE GASTOS
  let eurRow;
  let bobRow;
  ws.eachRow((row) => {
    if (row.getCell(4).value === 'Aerolínea Iberia') eurRow = row;
    if (row.getCell(4).value === 'Restaurante aeropuerto') bobRow = row;
  });
  assert.ok(eurRow, 'EUR expense row should be present');
  assert.equal(eurRow.getCell(6).value, 100);
  assert.equal(eurRow.getCell(7).value, 'EUR');
  assert.equal(eurRow.getCell(8).value, 1.15);
  assert.match(String(eurRow.getCell(9).value), /ExchangeRate-API · 13\/11\/2026/);
  assert.equal(eurRow.getCell(10).value, 115);
  assert.equal(eurRow.getCell(11).value.result, 8885);
  assert.match(eurRow.getCell(13).value.hyperlink, /https:\/\/example\.test\/api\/hart\/comprobantes\/623ca6f5-70ca-4fa7-95a0-41aec20238cc/);

  assert.ok(bobRow, 'BOB expense row should be present');
  assert.equal(bobRow.getCell(6).value, 100);
  assert.equal(bobRow.getCell(7).value, 'BOB');
  assert.equal(bobRow.getCell(8).value, 0.14);
  assert.equal(bobRow.getCell(9).value, 'Manual');
  assert.equal(bobRow.getCell(10).value, 14);
  assert.equal(bobRow.getCell(11).value.result, 8871);
  assert.match(String(bobRow.getCell(12).value), /Declaración jurada/);
});

test('Excel (EN) translates labels, categories, and all Spanish form text into English and embeds signature', async () => {
  const expense = {
    ...validateExpense({
      ...base(),
      categoria: 'alojamiento',
      proveedor: 'Hotel Centro Histórico',
      descripcion: 'Tres noches de hospedaje cerca de la sede del congreso',
      original_currency: 'EUR',
      original_amount: 200,
      exchange_rate: 1.1,
      has_receipt: true,
      rate_source: 'api',
      rate_date: '2026-11-15T00:00:00Z',
    }),
    project_id: 'HART',
    pdf_url: '/ignored',
    created_at: '2026-11-15T10:00:00Z',
  };

  const dict = new Map([
    ['Hotel Centro Histórico', 'Historic Center Hotel'],
    ['Tres noches de hospedaje cerca de la sede del congreso', 'Three nights of lodging near the conference venue'],
  ]);
  const requested = [];
  const fakeTranslate = async (texts) => {
    for (const t of texts) if (t) requested.push(t);
    return (s) => (s ? dict.get(s.trim()) ?? s : '');
  };

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await buildHartReport([expense], 'https://example.test', {
    budget: 9000,
    lang: 'en',
    firmaPng: signaturePng(),
    translate: fakeTranslate,
  }));
  const ws = wb.getWorksheet('HART Expense Report 2026');
  assert.ok(ws, 'English worksheet should exist');
  assert.equal(ws.getImages().length, 1);
  assert.ok(requested.includes('Hotel Centro Histórico'));
  assert.ok(requested.includes('Tres noches de hospedaje cerca de la sede del congreso'));

  let detailRow;
  const allText = [];
  ws.eachRow((row) => {
    row.eachCell((cell) => {
      if (typeof cell.value === 'string') allText.push(cell.value);
    });
    if (row.getCell(4).value === 'Historic Center Hotel') detailRow = row;
  });
  assert.ok(detailRow, 'Translated vendor row should exist');
  assert.equal(detailRow.getCell(3).value, 'Lodging & Accommodation');
  assert.equal(detailRow.getCell(5).value, 'Three nights of lodging near the conference venue');
  assert.equal(detailRow.getCell(6).value, 200);
  assert.equal(detailRow.getCell(7).value, 'EUR');
  assert.equal(detailRow.getCell(8).value, 1.1);
  assert.equal(detailRow.getCell(9).value, 'ExchangeRate-API · 2026-11-15');
  assert.equal(detailRow.getCell(10).value, 220);
  assert.equal(detailRow.getCell(11).value.result, 8780);
  assert.equal(detailRow.getCell(12).value, 'Official invoice / receipt');
  assert.equal(detailRow.getCell(13).value.text, 'View PDF');
  assert.ok(allText.includes('FUND HOLDER INFORMATION'));
  assert.ok(allText.includes('SUMMARY BY CURRENCY & EXCHANGE RATE'));
  assert.ok(allText.includes('FUND HOLDER SIGNATURE'));
  assert.ok(!allText.some((s) => /RENDICIÓN DE FONDOS|Alojamiento e Hospedaje|Hotel Centro Histórico|hospedaje/i.test(s)));
});

test('protected PDF receipts are archived byte-for-byte instead of losing their original content', async () => {
  const original = await PDFDocument.create(); original.addPage();
  // An encryption dictionary marks this structural fixture as protected.
  original.context.trailerInfo.Encrypt = original.context.register(original.context.obj({ Filter: 'Standard', V: 1, R: 2, P: -4 }));
  const bytes = await original.save({ useObjectStreams: false });
  const expense = validateExpense({ ...base(), has_receipt: true, original_amount: 30 });
  assert.deepEqual(await buildHartPdf(expense, { bytes, mime: 'application/pdf' }), bytes);
  assert.equal(await rebuildHartReceiptPdf(expense, bytes), null);
});

test('rebuildHartReceiptPdf refreshes cover metadata on edit while preserving attached receipt pages', async () => {
  const original = await PDFDocument.create();
  original.addPage();
  original.addPage();
  const initialExpense = validateExpense({
    ...base(),
    has_receipt: true,
    categoria: 'vuelos',
    proveedor: 'Hotel sin categorizar',
    original_currency: 'EUR',
    original_amount: 50,
    exchange_rate: 1.1,
  });
  const initialPdfBytes = await buildHartPdf(initialExpense, { bytes: await original.save(), mime: 'application/pdf' });
  const updatedExpense = validateExpense({
    ...base(),
    has_receipt: true,
    categoria: 'alojamiento',
    proveedor: 'Hotel Turín Actualizado',
    descripcion: 'Tres noches corregidas',
    original_currency: 'EUR',
    original_amount: 60,
    exchange_rate: 1.1,
  });
  const rebuiltBytes = await rebuildHartReceiptPdf(updatedExpense, initialPdfBytes);
  assert.ok(rebuiltBytes, 'Rebuilt PDF should be generated for HART receipt PDFs');
  const rebuilt = await PDFDocument.load(rebuiltBytes);
  assert.equal(rebuilt.getPageCount(), 3);
  assert.equal(rebuilt.getTitle(), 'IEEE HART 2026 - Hotel Turín Actualizado');
  assert.equal(rebuilt.getCreator(), 'IEEE HART 2026');
});
