import type { Db } from '../../db.ts';
import { isOrderField } from './parse.ts';
import { isPersonalColumn } from './drop.ts';
import type { OrderField } from '../../../shared/verpackung/orders.ts';

/** The last import's header mapping, so the next file with the same headers does not ask again. */
export async function rememberedMapping(db: Db, organizationId: string): Promise<Record<string, OrderField>> {
  const rows = await db.selectFrom('audit_event').select('diff')
    .where('organization_id', '=', organizationId)
    .where('action', '=', 'order.imported')
    .orderBy('at', 'desc')
    .limit(30)
    .execute();
  for (const row of rows) {
    const map = columnMapOf(row.diff);
    if (map) return map;
  }
  return {};
}

export function columnMapOf(diff: unknown): Record<string, OrderField> | null {
  const parsed = typeof diff === 'string' ? JSON.parse(diff) as unknown : diff;
  if (!parsed || typeof parsed !== 'object' || !('columnMap' in parsed)) return null;
  const raw = (parsed as { columnMap?: unknown }).columnMap;
  if (!raw || typeof raw !== 'object') return null;
  const out: Record<string, OrderField> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (isPersonalColumn(key) || typeof value !== 'string' || !isOrderField(value)) continue;
    out[key] = value;
  }
  return Object.keys(out).length ? out : null;
}
