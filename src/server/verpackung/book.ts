import type { BookingSource } from '../db.ts';
import type { Db } from '../db.ts';
import { audit } from '../audit.ts';
import { Problem } from '../http/problem.ts';
import type { Actor } from '../policy.ts';
import { assertCodeForYear } from './codes.ts';

export interface BookingInput {
  year: number;
  systemId: string | null;
  materialCode: string;
  milligrams: number;
  sourceKind: BookingSource;
  orderLineId?: string | null;
  shipmentId?: string | null;
  packComponentId: string;
  count?: number | null;
  importId?: string | null;
}

/** Inserts one immutable booking. A correction is another call, never an update of milligrams. */
export async function writeBooking(tx: Db, actor: Actor, input: BookingInput) {
  const orderLineId = input.orderLineId ?? null;
  const shipmentId = input.shipmentId ?? null;
  const count = input.count ?? null;
  if (input.milligrams === 0) throw new Problem(422, 'empty-booking', 'Eine Buchung braucht eine Menge ungleich null.');
  if (input.sourceKind === 'order_line' && (!orderLineId || shipmentId || count !== null)) {
    throw new Problem(422, 'booking-origin', 'Eine Buchung aus einem Auftrag braucht die Auftragszeile, keine Sendung.');
  }
  if (input.sourceKind === 'shipment' && (!shipmentId || orderLineId || count !== null)) {
    throw new Problem(422, 'booking-origin', 'Eine Buchung aus einer Sendung braucht die Sendung, keine Auftragszeile.');
  }
  if (input.sourceKind === 'piece' && (orderLineId || shipmentId || count === null || count <= 0)) {
    throw new Problem(422, 'booking-origin', 'Eine Stückrechnung braucht eine Stückzahl und keinen Auftrag.');
  }
  if (input.sourceKind === 'credit' && count !== null) {
    throw new Problem(422, 'booking-origin', 'Eine Gutschrift braucht genau eine Auftragszeile oder eine Sendung.');
  }
  if (input.sourceKind === 'credit' && ((orderLineId === null) === (shipmentId === null))) {
    throw new Problem(422, 'booking-origin', 'Eine Gutschrift braucht genau eine Auftragszeile oder eine Sendung.');
  }
  assertCodeForYear(input.year, input.materialCode);
  const component = await tx.selectFrom('pack_component').select(['id', 'organization_id']).where('id', '=', input.packComponentId).executeTakeFirst();
  if (!component || component.organization_id !== actor.organizationId) throw new Problem(404, 'not-found', 'Bestandteil nicht gefunden.');
  const row = await tx.insertInto('booking').values({
    organization_id: actor.organizationId,
    year: input.year,
    system_id: input.systemId,
    material_code: input.materialCode,
    milligrams: input.milligrams,
    source_kind: input.sourceKind,
    order_line_id: orderLineId,
    shipment_id: shipmentId,
    pack_component_id: input.packComponentId,
    count,
    import_id: input.importId ?? null,
  }).returning('id').executeTakeFirstOrThrow();
  await audit(tx, actor.organizationId, actor, {
    action: 'booking.added',
    entityType: 'booking',
    entityId: row.id,
    diff: { year: input.year, materialCode: input.materialCode, milligrams: input.milligrams, sourceKind: input.sourceKind, packComponentId: input.packComponentId },
  });
  return { id: row.id };
}
