import { NextRequest, NextResponse } from 'next/server';
import { validateExpense, isUuid } from '../domain';
import { buildHartPdf, rebuildHartReceiptPdf } from '../pdf';
import { db, ensureBucket, EXPENSE_COLUMNS, HART_BUCKET, receiptPath, reportPath, MAX_RECEIPT_BYTES } from './db';

function envFirmaPng(): Buffer | null {
  const b64 = process.env.FIRMA_PNG_BASE64?.trim();
  if (!b64) return null;
  try {
    const buf = Buffer.from(b64, 'base64');
    return buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47 ? buf : null;
  } catch {
    return null;
  }
}

export type HartExpensesDeps = {
  getFirmaPng?: () => Buffer | null;
};

export function createHartExpensesHandlers(deps: HartExpensesDeps = {}) {
  async function downloadPendingReceipt(client: ReturnType<typeof db>, id: string) {
    const { data, error } = await client.storage.from(HART_BUCKET).download(receiptPath(id));
    if (error || !data) return { error: 'Sube una factura o recibo antes de guardar.' as const };
    if (data.size > MAX_RECEIPT_BYTES) return { error: 'El comprobante supera 20 MB.' as const };
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(data.type)) return { error: 'Formato de comprobante inválido.' as const };
    return { receipt: { bytes: new Uint8Array(await data.arrayBuffer()), mime: data.type } };
  }

  async function GET() {
    try {
      const { data, error } = await db()
        .from('gastos')
        .select(EXPENSE_COLUMNS)
        .eq('project_id', 'HART')
        .order('fecha', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
    } catch (e) {
      console.error('HART list:', e);
      return NextResponse.json({ error: 'No se pudieron cargar los gastos HART. Comprueba la migración y la conexión.' }, { status: 500 });
    }
  }

  async function POST(req: NextRequest) {
    let expense;
    try { expense = validateExpense(await req.json()); }
    catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : 'Datos inválidos.' }, { status: 400 }); }
    const client = db();
    try {
      const existing = await client.from('gastos').select('id').eq('project_id', 'HART').eq('id', expense.id).maybeSingle();
      if (existing.error) throw existing.error;
      if (existing.data) return NextResponse.json({ error: 'Este gasto ya está registrado. Actualiza la lista.' }, { status: 409 });
      let receipt: { bytes: Uint8Array; mime: string } | undefined;
      if (expense.has_receipt) {
        const dl = await downloadPendingReceipt(client, expense.id);
        if ('error' in dl) return NextResponse.json({ error: dl.error }, { status: 400 });
        receipt = dl.receipt;
      }
      const firmaPng = !expense.has_receipt ? (deps.getFirmaPng ? deps.getFirmaPng() : envFirmaPng()) : null;
      let pdf;
      try { pdf = await buildHartPdf(expense, receipt, { firmaPng }); }
      catch { return NextResponse.json({ error: 'No se pudo validar el comprobante o la firma. Usa un PDF o una imagen JPG/PNG válida.' }, { status: 400 }); }
      await ensureBucket(client);
      const uploaded = await client.storage.from(HART_BUCKET).upload(reportPath(expense.id), pdf, { contentType: 'application/pdf', upsert: false });
      if (uploaded.error) throw uploaded.error;
      const { signature: _signature, ...values } = expense;
      void _signature;
      const result = await client.from('gastos').insert({
        ...values, project_id: 'HART', monto_bob: expense.original_currency === 'BOB' ? expense.original_amount : null,
        monto_usd: expense.amount_usd, tipo_comprobante: expense.has_receipt ? 'recibo' : 'sin_comprobante',
        pdf_url: `/api/hart/comprobantes/${expense.id}`,
      }).select(EXPENSE_COLUMNS).single();
      if (result.error) {
        await client.storage.from(HART_BUCKET).remove([reportPath(expense.id)]);
        throw result.error;
      }
      // The report already contains the original; do not retain a second copy.
      if (expense.has_receipt) await client.storage.from(HART_BUCKET).remove([receiptPath(expense.id)]);
      return NextResponse.json(result.data, { status: 201 });
    } catch (e) {
      console.error('HART save:', e);
      return NextResponse.json({ error: 'No se pudo guardar el gasto HART. Puedes reintentar.' }, { status: 500 });
    }
  }

  async function PATCH(req: NextRequest) {
    let body: Record<string, unknown>;
    try { body = await req.json(); }
    catch { return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 }); }
    const replaceReceipt = body?.replace_receipt === true;
    let expense;
    try { expense = validateExpense(body); }
    catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : 'Datos inválidos.' }, { status: 400 }); }

    const client = db();
    try {
      const existing = await client
        .from('gastos')
        .select('id,has_receipt')
        .eq('project_id', 'HART')
        .eq('id', expense.id)
        .maybeSingle();
      if (existing.error) throw existing.error;
      if (!existing.data) return NextResponse.json({ error: 'Gasto HART no encontrado.' }, { status: 404 });

      if (expense.has_receipt && !existing.data.has_receipt && !replaceReceipt) {
        return NextResponse.json({ error: 'Adjunta la factura o recibo oficial antes de guardar.' }, { status: 400 });
      }

      let newPdf: Uint8Array | null = null;
      let previousPdf: Uint8Array | null = null;

      if (!expense.has_receipt) {
        const firmaPng = deps.getFirmaPng ? deps.getFirmaPng() : envFirmaPng();
        try { newPdf = await buildHartPdf(expense, undefined, { firmaPng }); }
        catch { return NextResponse.json({ error: 'No se pudo generar la declaración jurada actualizada.' }, { status: 400 }); }
      } else if (replaceReceipt) {
        const dl = await downloadPendingReceipt(client, expense.id);
        if ('error' in dl) return NextResponse.json({ error: dl.error }, { status: 400 });
        try { newPdf = await buildHartPdf(expense, dl.receipt); }
        catch { return NextResponse.json({ error: 'No se pudo validar el comprobante. Usa un PDF o una imagen JPG/PNG válida.' }, { status: 400 }); }
      } else {
        // Keep existing receipt evidence and refresh its HART cover page with updated fields.
        const current = await client.storage.from(HART_BUCKET).download(reportPath(expense.id));
        if (!current.error && current.data) {
          previousPdf = new Uint8Array(await current.data.arrayBuffer());
          newPdf = await rebuildHartReceiptPdf(expense, previousPdf);
        }
      }

      if (newPdf) {
        await ensureBucket(client);
        const uploaded = await client.storage.from(HART_BUCKET).upload(reportPath(expense.id), newPdf, {
          contentType: 'application/pdf',
          upsert: true,
        });
        if (uploaded.error) throw uploaded.error;
      }

      const { signature: _signature, id: _id, ...values } = expense;
      void _signature;
      void _id;
      const result = await client
        .from('gastos')
        .update({
          ...values,
          monto_bob: expense.original_currency === 'BOB' ? expense.original_amount : null,
          monto_usd: expense.amount_usd,
          tipo_comprobante: expense.has_receipt ? 'recibo' : 'sin_comprobante',
          pdf_url: `/api/hart/comprobantes/${expense.id}`,
        })
        .eq('project_id', 'HART')
        .eq('id', expense.id)
        .select(EXPENSE_COLUMNS)
        .single();

      if (result.error) {
        if (newPdf && previousPdf) {
          await client.storage.from(HART_BUCKET).upload(reportPath(expense.id), previousPdf, {
            contentType: 'application/pdf',
            upsert: true,
          });
        }
        throw result.error;
      }

      if (replaceReceipt) {
        await client.storage.from(HART_BUCKET).remove([receiptPath(expense.id)]);
      }
      return NextResponse.json(result.data, { status: 200 });
    } catch (e) {
      console.error('HART update:', e);
      return NextResponse.json({ error: 'No se pudo actualizar el gasto HART. Puedes reintentar.' }, { status: 500 });
    }
  }

  async function DELETE(req: NextRequest) {
    let id;
    try { ({ id } = await req.json()); } catch { /* validated below */ }
    if (!isUuid(id)) return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 });
    try {
      const client = db();
      const { data, error } = await client.from('gastos').delete().eq('project_id', 'HART').eq('id', id).select('id').maybeSingle();
      if (error) throw error;
      if (!data) return NextResponse.json({ error: 'Gasto HART no encontrado.' }, { status: 404 });
      const removed = await client.storage.from(HART_BUCKET).remove([reportPath(id), receiptPath(id)]);
      if (removed.error) console.error('HART storage cleanup:', removed.error);
      return NextResponse.json({ success: true });
    } catch (e) {
      console.error('HART delete:', e);
      return NextResponse.json({ error: 'No se pudo eliminar el gasto.' }, { status: 500 });
    }
  }

  return { GET, POST, PATCH, DELETE };
}

export const { GET, POST, PATCH, DELETE } = createHartExpensesHandlers();
