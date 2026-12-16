import { createHartExpensesHandlers } from '@hart/server/expenses';
import { getFirmaPng } from '@/lib/server/firma';

export const { GET, POST, PATCH, DELETE } = createHartExpensesHandlers({ getFirmaPng });
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
