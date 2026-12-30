import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { UiLang } from '../../../shared/lang.ts';
import { orderDto, orderInput, orderList, type OrderDto } from '../../../shared/verpackung/orders.ts';
import { audit } from '../../audit.ts';
import { requireActor } from '../../auth/session.ts';
import type { Db } from '../../db.ts';
import { assertCanAdd } from '../../limits.ts';
import { orders as catalog } from '../../lang/catalog/verpackung/orders.ts';
import { Problem } from '../../http/problem.ts';
import { requirePermission } from '../../policy.ts';
import { applyOrder, type OrderDraft } from '../../verpackung/import/apply.ts';

const tags = ['packaging'];

function t(lang: UiLang, key: keyof typeof catalog.de, vars?: Record<string, string | number>) {
  const text = (lang === 'en' ? catalog.en[key] : undefined) ?? catalog.de[key];
  return vars ? text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m)) : text;
}

/** Orders without customer names. A counted German shipment is one row, not one per line. */
export const orderRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get('/orders', { schema: { tags, summary: 'Aufträge lesen', response: { 200: orderList } } }, async (req) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'read');
    return { items: await listOrders(app.db, actor.organizationId) };
  });

  app.post('/orders', { schema: { tags, summary: 'Auftrag anlegen', body: orderInput, response: { 201: orderDto } } }, async (req, reply) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'write');
    await assertCanAdd(app.db, actor.organizationId, 'order');
    const body = req.body;
    const draft: OrderDraft = {
      externalNumber: body.externalNumber ?? null,
      orderedOn: body.orderedOn ?? null,
      shippedOn: body.shippedOn ?? null,
      destinationCountry: body.destinationCountry ?? null,
      financialStatus: body.financialStatus ?? null,
      fulfillmentStatus: body.fulfillmentStatus ?? null,
      yearUnclear: false,
      importId: null,
      lines: body.lines.map((line) => ({ sku: line.sku ?? null, quantity: line.quantity, requiresShipping: line.requiresShipping ?? true })),
    };
    const id = await app.db.transaction().execute(async (tx) => {
      const applied = await applyOrder(tx, actor, draft);
      await audit(tx, actor.organizationId, actor, { action: 'order.imported', entityType: 'shop_order', entityId: applied.id, diff: { manual: true } });
      return applied.id;
    });
    reply.status(201);
    const items = await listOrders(app.db, actor.organizationId, id);
    return items[0] ?? Promise.reject(new Problem(404, 'not-found', t(req.uiLang, 'verpackung.orders.missing')));
  });
};

export async function listOrders(db: Db, organizationId: string, id?: string): Promise<OrderDto[]> {
  let q = db.selectFrom('shop_order').selectAll().where('organization_id', '=', organizationId);
  if (id) q = q.where('id', '=', id);
  const orders = await q.orderBy('ordered_on', 'desc').orderBy('created_at', 'desc').limit(500).execute();
  if (!orders.length) return [];
  const ids = orders.map((o) => o.id);
  const lines = await db.selectFrom('order_line').selectAll().where('order_id', 'in', ids).orderBy('created_at').execute();
  const shipments = await db.selectFrom('shipment').selectAll().where('order_id', 'in', ids).execute();
  const points = await db.selectFrom('open_point').select(['order_id', 'kind', 'reason']).where('order_id', 'in', ids).execute();
  const bookings = await db.selectFrom('booking')
    .leftJoin('order_line', 'order_line.id', 'booking.order_line_id')
    .leftJoin('shipment', 'shipment.id', 'booking.shipment_id')
    .select(['booking.material_code', 'booking.milligrams', 'order_line.order_id as line_order', 'shipment.order_id as ship_order'])
    .where('booking.organization_id', '=', organizationId)
    .execute();
  const count = new Map<string, number>();
  const mass = new Map<string, Map<string, number>>();
  for (const row of bookings) {
    const orderId = row.line_order ?? row.ship_order;
    if (!orderId) continue;
    count.set(orderId, (count.get(orderId) ?? 0) + 1);
    const byCode = mass.get(orderId) ?? new Map<string, number>();
    byCode.set(row.material_code, (byCode.get(row.material_code) ?? 0) + Number(row.milligrams));
    mass.set(orderId, byCode);
  }
  return orders.map((order) => ({
    id: order.id,
    externalNumber: order.external_number,
    orderedOn: order.ordered_on,
    shippedOn: shipments.find((s) => s.order_id === order.id)?.shipped_on ?? null,
    destinationCountry: order.destination_country,
    financialStatus: order.financial_status,
    fulfillmentStatus: order.fulfillment_status,
    importId: order.import_id,
    counted: shipments.some((s) => s.order_id === order.id && s.counted),
    bookingCount: count.get(order.id) ?? 0,
    bookedMilligrams: [...(mass.get(order.id) ?? [])].map(([materialCode, milligrams]) => ({ materialCode, milligrams })),
    lines: lines.filter((l) => l.order_id === order.id).map((l) => ({ id: l.id, sku: l.sku, quantity: l.quantity, requiresShipping: l.requires_shipping })),
    openPoints: points.filter((p) => p.order_id === order.id).map((p) => ({ kind: p.kind, reason: p.reason })),
  }));
}
