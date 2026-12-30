import { z } from 'zod';
import { BOOKING_SOURCE, OPEN_POINT_KIND } from './common.ts';

/** Stored kilogram text: optional minus, digits, comma, exactly three decimal places. 0,001 kg is 1000 mg. */
export const MASS_TEXT = /^-?\d+,\d{3}$/;

const massText = z.string().regex(MASS_TEXT);

/**
 * Parses a stored kilogram text into whole milligrams. Returns null when the text is not the stored form.
 * Does not round. Callers compare this with `storedSum`, they do not invent a second rounding.
 */
export function parseMassText(text: string): number | null {
  const match = /^(-?)(\d+),(\d{3})$/.exec(text);
  if (!match) return null;
  if (match[2]!.length > 1 && match[2]!.startsWith('0')) return null;
  const milligrams = Number(match[2]) * 1_000_000 + Number(match[3]) * 1_000;
  if (!Number.isSafeInteger(milligrams)) return null;
  return match[1] === '-' ? -milligrams : milligrams;
}

/** Both files share one flag. A mismatch never closes the sheet and leaves the LUCID file open, or the reverse. */
export function readingsOf(blocked: boolean) {
  const state = blocked ? 'closed' as const : 'open' as const;
  return { blocked, sheet: state, lucid: state };
}

export const fileReadings = z.object({
  blocked: z.boolean(),
  sheet: z.enum(['closed', 'open']),
  lucid: z.enum(['closed', 'open']),
});

export const bookingOrigin = z.object({
  bookingId: z.uuid(),
  sourceKind: z.enum(BOOKING_SOURCE),
  milligrams: z.number().int(),
  count: z.number().int().nullable(),
  packName: z.string(),
  componentName: z.string(),
  componentSource: z.enum(['weighed', 'supplier_sheet', 'none']),
  orderNumber: z.string().nullable(),
  lineQuantity: z.number().int().nullable(),
});

export const storedSumLine = z.object({
  materialCode: z.string(),
  milligramsRaw: z.number().int(),
  massText,
  sheetText: massText,
  fileText: massText,
  origins: z.array(bookingOrigin),
});

export const sumGroup = z.object({
  systemId: z.uuid().nullable(),
  operatorId: z.string().nullable(),
  sums: z.array(storedSumLine),
});

export const openPointShape = z.enum(['line', 'shipment', 'both', 'none']);

export const openPointDto = z.object({
  id: z.uuid(),
  kind: z.enum(OPEN_POINT_KIND),
  status: z.enum(['open', 'decided']),
  blocksExport: z.boolean(),
  reason: z.string().nullable(),
  year: z.number().int().nullable(),
  materialCode: z.string().nullable(),
  systemId: z.uuid().nullable(),
  orderNumber: z.string().nullable(),
  destinationCountry: z.string().nullable(),
  differenceText: massText.nullable(),
  packComponentId: z.uuid().nullable(),
  shape: openPointShape,
  bookable: z.boolean(),
});

export const yearQuery = z.object({
  year: z.coerce.number().int().min(2019).max(2100),
  systemId: z.uuid().optional(),
});

export const yearLedger = z.object({
  year: z.number().int(),
  files: fileReadings,
  groups: z.array(sumGroup),
  heldOut: z.array(openPointDto),
  systems: z.array(z.object({ id: z.uuid(), operatorId: z.string() })),
  components: z.array(z.object({
    id: z.uuid(),
    name: z.string(),
    packName: z.string(),
    materialCode: z.string(),
    milligrams: z.number().int(),
    source: z.enum(['weighed', 'supplier_sheet']),
  })),
});

export const bookingCreate = z.object({
  kind: z.enum(['piece', 'typed']),
  year: z.number().int().min(2019).max(2100),
  systemId: z.uuid().nullable().optional(),
  packComponentId: z.uuid().optional(),
  count: z.number().int().min(1).max(1_000_000).optional(),
  materialCode: z.string().regex(/^\d{5}$/).optional(),
  massText: massText.optional(),
}).superRefine((body, ctx) => {
  if (body.kind === 'piece') {
    if (!body.packComponentId) ctx.addIssue({ code: 'custom', path: ['packComponentId'], message: 'Bestandteil fehlt.' });
    if (!body.count) ctx.addIssue({ code: 'custom', path: ['count'], message: 'Stückzahl fehlt.' });
    return;
  }
  if (!body.systemId) ctx.addIssue({ code: 'custom', path: ['systemId'], message: 'System fehlt.' });
  if (!body.materialCode) ctx.addIssue({ code: 'custom', path: ['materialCode'], message: 'Materialcode fehlt.' });
  if (!body.massText || parseMassText(body.massText) === null) ctx.addIssue({ code: 'custom', path: ['massText'], message: 'Drei Nachkommastellen, Komma.' });
});

export const bookingResult = z.object({
  kind: z.enum(['piece', 'typed']),
  id: z.uuid(),
  files: fileReadings,
  differenceText: massText.nullable(),
  storedText: massText.nullable(),
});

export const openPointQuery = z.object({
  status: z.enum(['open', 'decided', 'all']).default('open'),
  year: z.coerce.number().int().min(2019).max(2100).optional(),
});

export const openPointList = z.object({ items: z.array(openPointDto) });

export const decideBody = z.object({
  reason: z.string().trim().min(1, 'Der Grund fehlt.').max(500),
  outcome: z.enum(['leave-out', 'book', 'credit']),
  year: z.number().int().min(2019).max(2100).optional(),
  systemId: z.uuid().nullable().optional(),
  count: z.number().int().min(1).max(1_000_000).optional(),
});

export type YearLedger = z.infer<typeof yearLedger>;
export type OpenPointDto = z.infer<typeof openPointDto>;
export type BookingCreate = z.infer<typeof bookingCreate>;
export type DecideBody = z.infer<typeof decideBody>;
