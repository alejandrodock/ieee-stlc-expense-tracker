import { NextRequest, NextResponse } from 'next/server';
import { db, EXPENSE_COLUMNS } from './db';
import { buildHartReport, hartReportFilename, type HartTranslateFn } from '../report';
import { DEFAULT_BUDGET_USD, type Expense, type Lang } from '../domain';

export function hartBudget() {
  const configured = Number(process.env.HART_BUDGET_USD ?? DEFAULT_BUDGET_USD);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_BUDGET_USD;
}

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

export type HartExportDeps = {
  getFirmaPng?: () => Buffer | null;
  translateToEnglish?: HartTranslateFn;
};

export function createHartExportHandler(deps: HartExportDeps = {}) {
  return async function GET(req: NextRequest) {
    const lang: Lang = req.nextUrl.searchParams.get('lang') === 'en' ? 'en' : 'es';
    try {
      const { data, error } = await db()
        .from('gastos')
        .select(EXPENSE_COLUMNS)
        .eq('project_id', 'HART')
        .order('fecha', { ascending: true })
        .order('created_at', { ascending: true });
      if (error) throw error;

      const firmaPng = deps.getFirmaPng ? deps.getFirmaPng() : envFirmaPng();
      const file = await buildHartReport((data ?? []) as Expense[], req.nextUrl.origin, {
        budget: hartBudget(),
        lang,
        firmaPng,
        translate: lang === 'en' ? deps.translateToEnglish : undefined,
      });

      return new NextResponse(new Uint8Array(file), {
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${hartReportFilename(lang)}"`,
          'Cache-Control': 'no-store',
        },
      });
    } catch (e) {
      console.error('HART export:', e);
      return NextResponse.json({ error: 'No se pudo exportar HART.' }, { status: 500 });
    }
  };
}

export const GET = createHartExportHandler();
