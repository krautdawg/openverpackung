import { z } from 'zod';
import { OPEN_POINT_KIND } from './common.ts';

/** Lane l2. The order number column `Name` is not a customer name. */
export const ordersReady = true;

export const ORDER_FIELDS = [
  'external_number',
  'ordered_on',
  'shipped_on',
  'financial_status',
  'fulfillment_status',
  'destination_country',
  'sku',
  'quantity',
  'requires_shipping',
] as const;

export type OrderField = (typeof ORDER_FIELDS)[number];

/** Exact payment statuses that stay out of the booking and of both files until a person decides. A partial refund is not one of them. */
const HELD_FINANCIAL_STATUS = new Set(['refunded', 'cancelled', 'canceled', 'voided']);

export function financialStatusHeldOut(status: string | null | undefined): boolean {
  return HELD_FINANCIAL_STATUS.has(status?.trim().toLowerCase() ?? '');
}

export const ROW_ERROR = ['empty-quantity', 'bad-quantity', 'unreadable-date', 'missing-number', 'missing-sku', 'country-conflict'] as const;
export type RowError = (typeof ROW_ERROR)[number];

export const columnMapping = z.record(z.string().max(200), z.enum(ORDER_FIELDS));

export const orderLineInput = z.object({
  sku: z.string().trim().max(80).nullish(),
  quantity: z.number().int().positive(),
  requiresShipping: z.boolean().optional(),
});

export const orderInput = z.object({
  externalNumber: z.string().trim().max(80).nullish(),
  orderedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  shippedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  destinationCountry: z.string().trim().max(80).nullish(),
  financialStatus: z.string().trim().max(40).nullish(),
  fulfillmentStatus: z.string().trim().max(40).nullish(),
  lines: z.array(orderLineInput).min(1).max(200),
});

export const orderLineDto = z.object({
  id: z.uuid(),
  sku: z.string().nullable(),
  quantity: z.number().int(),
  requiresShipping: z.boolean(),
});

export const openPointDto = z.object({
  kind: z.enum(OPEN_POINT_KIND),
  reason: z.string().nullable(),
});

export const bookedMass = z.object({
  materialCode: z.string(),
  milligrams: z.number().int(),
});

export const orderDto = z.object({
  id: z.uuid(),
  externalNumber: z.string().nullable(),
  orderedOn: z.string().nullable(),
  shippedOn: z.string().nullable(),
  destinationCountry: z.string().nullable(),
  financialStatus: z.string().nullable(),
  fulfillmentStatus: z.string().nullable(),
  importId: z.uuid().nullable(),
  counted: z.boolean(),
  bookingCount: z.number().int(),
  bookedMilligrams: z.array(bookedMass),
  lines: z.array(orderLineDto),
  openPoints: z.array(openPointDto),
});

export const orderList = z.object({ items: z.array(orderDto) });

const previewLine = z.object({
  sku: z.string(),
  quantity: z.number().int(),
  requiresShipping: z.boolean(),
});

export const previewOrder = z.object({
  externalNumber: z.string(),
  orderedOn: z.string().nullable(),
  shippedOn: z.string().nullable(),
  destinationCountry: z.string().nullable(),
  financialStatus: z.string().nullable(),
  fulfillmentStatus: z.string().nullable(),
  lines: z.array(previewLine),
  counted: z.boolean(),
  duplicate: z.boolean(),
  openPoints: z.array(z.enum(OPEN_POINT_KIND)),
});

export const importPreview = z.object({
  id: z.uuid(),
  fileName: z.string(),
  rowCount: z.number().int(),
  mapping: columnMapping,
  unmapped: z.array(z.string()),
  dropped: z.array(z.string()),
  warnings: z.array(z.object({ externalNumber: z.string(), code: z.literal('known-order') })),
  errors: z.array(z.object({ rowNumber: z.number().int(), code: z.enum(ROW_ERROR) })),
  orders: z.array(previewOrder),
  shippingPackSet: z.boolean(),
});

export const importBody = z.object({
  fileName: z.string().trim().min(1, 'Pflichtfeld.').max(255),
  text: z.string().max(2_000_000).optional(),
  bytesBase64: z.string().max(3_000_000).optional(),
  mapping: columnMapping.optional(),
});

export const importCommit = z.object({
  id: z.uuid(),
  committed: z.number().int(),
  skipped: z.array(z.string()),
  bookings: z.number().int(),
  openPoints: z.number().int(),
});

export const importUndo = z.object({
  id: z.uuid(),
  undone: z.literal(true),
});

export type OrderInput = z.infer<typeof orderInput>;
export type OrderDto = z.infer<typeof orderDto>;
export type ImportPreview = z.infer<typeof importPreview>;
export type PreviewOrder = z.infer<typeof previewOrder>;

/** Two-letter code, or the raw text when it is not a code. Empty stays empty. Never rewrites a word into DE. */
export function countryCode(value: string | null | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  return /^[A-Za-z]{2}$/.test(text) ? text.toUpperCase() : text;
}

export function yearOf(date: string | null | undefined): number | null {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return Number(date.slice(0, 4));
}

/** True when both dates exist and their calendar years differ. One missing date is not a guess. */
export function yearsDiffer(orderedOn: string | null | undefined, shippedOn: string | null | undefined): boolean {
  const left = yearOf(orderedOn);
  const right = yearOf(shippedOn);
  return left !== null && right !== null && left !== right;
}
