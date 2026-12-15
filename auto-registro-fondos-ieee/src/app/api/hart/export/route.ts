import { createHartExportHandler } from '@hart/server/export';
import { getFirmaPng } from '@/lib/server/firma';
import { translateToEnglish } from '@/lib/server/translate';

export const GET = createHartExportHandler({ getFirmaPng, translateToEnglish });
export const dynamic = 'force-dynamic';
// La versión en inglés traduce los textos libres con una API externa.
export const maxDuration = 60;
