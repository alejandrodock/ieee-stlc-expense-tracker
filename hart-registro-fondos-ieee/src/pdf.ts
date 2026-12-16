import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { RESPONSABLE_HART, categoryLabel, type ExpenseInput } from './domain.ts';

export type BuildHartPdfOptions = {
  /** Stored digital signature PNG (same FIRMA_PNG_BASE64 used by STLC). */
  firmaPng?: Buffer | Uint8Array | null;
};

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

async function createCoverDocument(expense: ExpenseInput & { amount_usd: number }) {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage([595, 842]);
  let y = 790;
  const clean = (s: string) => Array.from(s).map(c => { try { regular.encodeText(c); return c; } catch { return '?'; } }).join('');
  const line = (s: string, size = 11, heavy = false) => {
    const font = heavy ? bold : regular;
    const words = clean(s).split(/\s+/);
    let row = '';
    const draw = () => {
      if (y < 60) { page = doc.addPage([595, 842]); y = 790; }
      page.drawText(row, { x: 44, y, size, font, color: rgb(0.04, 0.14, 0.23) });
      y -= size + 7; row = '';
    };
    for (const word of words) {
      // Split long uninterrupted text so user-entered values never overflow the page.
      for (const chunk of word.match(/.{1,60}/g) ?? ['']) {
        if (row && font.widthOfTextAtSize(row + ' ' + chunk, size) > 507) draw();
        row += (row ? ' ' : '') + chunk;
      }
    }
    draw();
  };
  doc.setTitle(`IEEE HART 2026 - ${expense.proveedor}`);
  doc.setSubject(expense.has_receipt ? 'Comprobante de gasto HART' : 'IEEE Expense Affidavit');
  doc.setCreator('IEEE HART 2026');
  line('IEEE HART 2026', 23, true);
  line(expense.has_receipt ? 'COMPROBANTE DE GASTO' : 'DECLARACIÓN JURADA DE GASTO MINORISTA', 13, true);
  y -= 14;
  line(`Proyecto: HART | Fecha: ${expense.fecha}`);
  line(`Referencia: ${expense.id}`);
  line(`Categoría: ${categoryLabel(expense.categoria)}`);
  line(`Proveedor: ${expense.proveedor}`);
  line(`Monto original: ${expense.original_amount.toFixed(2)} ${expense.original_currency}`);
  line(`Tipo de cambio aplicado: 1 ${expense.original_currency} = ${expense.exchange_rate} USD`);
  line(`Origen de tasa: ${expense.rate_source === 'api' ? 'ExchangeRate-API' : 'Manual'}${expense.rate_date ? ' | Fecha: ' + expense.rate_date : ''}`);
  line(`Total convertido: USD ${expense.amount_usd.toFixed(2)}`, 15, true);
  if (expense.descripcion) { y -= 8; line(`Descripción: ${expense.descripcion}`); }
  return {
    doc,
    getPage: () => page,
    setPage: (p: typeof page) => { page = p; },
    getY: () => y,
    setY: (next: number) => { y = next; },
    line,
  };
}

/** Server-generated report: neither client-supplied totals nor a client-made affidavit are trusted. */
export async function buildHartPdf(
  expense: ExpenseInput & { amount_usd: number },
  receipt?: { bytes: Uint8Array; mime: string },
  options?: BuildHartPdfOptions,
) {
  const ctx = await createCoverDocument(expense);
  const { doc, line } = ctx;
  if (!expense.has_receipt) {
    if (expense.amount_usd >= 25) throw new Error('La declaración requiere un total inferior a 25 USD.');
    const signerName = expense.signer_name.trim() || RESPONSABLE_HART.nombre;
    const isResponsable = signerName.toLowerCase() === RESPONSABLE_HART.nombre.toLowerCase();
    ctx.setY(ctx.getY() - 18);
    line(
      isResponsable
        ? `Yo, ${signerName}, con C.I. ${RESPONSABLE_HART.ci} y membresía IEEE ${RESPONSABLE_HART.membresiaIeee}, responsable de los fondos de IEEE HART 2026 (Travel Grant), declaro que el gasto indicado corresponde exclusivamente a actividades del programa, que no cuento con factura o recibo oficial por tratarse de un gasto menor (< 25 USD) y que los datos declarados son correctos.`
        : `Yo, ${signerName}, declaro que el gasto indicado corresponde a actividades de IEEE HART 2026, que no cuento con factura o recibo oficial y que los datos declarados son correctos. Solicito su consideración en la rendición de fondos.`,
    );
    line('IEEE Expense Affidavit — declaración de gasto sin comprobante.', 10);
    if (ctx.getY() < 180) { ctx.setPage(doc.addPage([595, 842])); ctx.setY(790); }

    let firmaBytes: Uint8Array | null = null;
    if (isValidPng(options?.firmaPng)) {
      firmaBytes = options.firmaPng;
    } else if (expense.signature) {
      const decoded = Buffer.from(expense.signature.split(',')[1] ?? '', 'base64');
      if (!isValidPng(decoded)) throw new Error('Imagen de firma inválida.');
      firmaBytes = decoded;
    }

    const lineW = 220;
    const lineY = ctx.getY() - 64;
    if (firmaBytes) {
      const signature = await doc.embedPng(firmaBytes);
      if (signature.width < 20 || signature.height < 20 || signature.width > 4096 || signature.height > 4096) {
        throw new Error('Imagen de firma inválida.');
      }
      const h = 52;
      const w = Math.min(lineW - 16, (signature.width / signature.height) * h);
      const hh = (signature.height / signature.width) * w;
      ctx.getPage().drawImage(signature, { x: 44 + (lineW - w) / 2, y: lineY - 4, width: w, height: hh });
    }
    ctx.getPage().drawLine({
      start: { x: 44, y: lineY },
      end: { x: 44 + lineW, y: lineY },
      thickness: 0.8,
      color: rgb(0.39, 0.45, 0.55),
    });
    ctx.setY(lineY - 16);
    line(signerName, 11, true);
    if (isResponsable) {
      line(`Responsable de fondos · C.I.: ${RESPONSABLE_HART.ci} · Membresía IEEE: ${RESPONSABLE_HART.membresiaIeee}`, 9.5);
    }
    line(`Lugar y fecha de declaración: La Paz, ${expense.fecha}`, 9.5);
  } else {
    if (!receipt?.bytes.length) throw new Error('Falta el comprobante.');
    if (receipt.mime === 'application/pdf') {
      const original = await PDFDocument.load(receipt.bytes, { ignoreEncryption: true });
      if (!original.getPageCount()) throw new Error('PDF sin páginas.');
      // Preserve protected receipts verbatim, like STLC. The currency and rate
      // still remain in the expense record and Excel export.
      if (original.isEncrypted) return receipt.bytes;
      for (const p of await doc.copyPages(original, original.getPageIndices())) doc.addPage(p);
    } else {
      const img = receipt.mime === 'image/png' ? await doc.embedPng(receipt.bytes) : await doc.embedJpg(receipt.bytes);
      const p = doc.addPage([595, 842]);
      const s = Math.min(507 / img.width, 754 / img.height);
      p.drawImage(img, { x: (595 - img.width * s) / 2, y: (842 - img.height * s) / 2, width: img.width * s, height: img.height * s });
    }
  }
  return doc.save();
}

/**
 * Rebuilds the cover page of an existing HART receipt PDF after an edit while keeping
 * its attached evidence pages intact (both scanned-image pages and attached PDF pages).
 * Returns null when the stored PDF is encrypted or not generated by HART, so the original
 * file is preserved verbatim (matching STLC's `rebuildComprobantePdf`).
 */
export async function rebuildHartReceiptPdf(
  expense: ExpenseInput & { amount_usd: number },
  existingBytes: Uint8Array,
): Promise<Uint8Array | null> {
  if (!expense.has_receipt) return null;
  let existing: PDFDocument;
  try {
    existing = await PDFDocument.load(existingBytes, { ignoreEncryption: true, updateMetadata: false });
  } catch {
    return null;
  }
  if (existing.isEncrypted) return null;
  if (existing.getCreator() !== 'IEEE HART 2026' || existing.getPageCount() < 2) return null;

  const { doc } = await createCoverDocument(expense);
  // Keep every evidence page after the original HART cover page(s).
  // When a cover wrapped onto >1 page, only page 0 is standard unless description was huge;
  // check standard case (page 0 is cover, pages 1..N are original receipt/image).
  const copied = await doc.copyPages(existing, existing.getPageIndices().slice(1));
  for (const p of copied) doc.addPage(p);
  return doc.save();
}
