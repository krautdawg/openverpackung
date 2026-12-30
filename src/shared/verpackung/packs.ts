import { z } from 'zod';
import { COMPONENT_SOURCE, MATERIAL_CODES_FROM_2027, MATERIAL_CODES_UNTIL_2026, PACK_KIND, PRODUCER_STATUS } from './common.ts';

/** Two letters and 13 digits. The app never fills this in. */
export const OPERATOR_ID = /^[A-Z]{2}[0-9]{13}$/;

export const roleStatus = z.enum(PRODUCER_STATUS);
export const packKind = z.enum(PACK_KIND);
export const componentSource = z.enum(COMPONENT_SOURCE);

const version = z.string();
const day = z.string();

export const operatorGuide = z.object({
  title: z.string(),
  version: z.string(),
  issuedOn: day,
  readOn: day,
  url: z.string(),
  section: z.string(),
  /** The guide table is a help, not a closed legal list. */
  closedLegalList: z.literal(false),
  rows: z.array(z.object({ name: z.string(), operatorId: z.string() })),
});
export type OperatorGuide = z.infer<typeof operatorGuide>;

export const packagingProfile = z.object({
  id: z.uuid().nullable(),
  version,
  producerStatus: roleStatus,
  manufacturerStatus: roleStatus,
  lucidRegistrationNumber: z.string().nullable(),
  previousYearMassMg: z.number().int().nullable(),
  servicePackOnly: z.boolean(),
  defaultShippingPackId: z.uuid().nullable(),
  /** True when the typed registration number and a system number differ. Not a licence check. */
  numbersDisagree: z.boolean(),
});
export type PackagingProfile = z.infer<typeof packagingProfile>;

export const packagingProfilePut = z.object({
  producerStatus: roleStatus,
  manufacturerStatus: roleStatus,
  lucidRegistrationNumber: z.string().trim().max(200).nullable(),
  servicePackOnly: z.boolean(),
  defaultShippingPackId: z.uuid().nullable(),
  /** Absent leaves the stored previous-year mass alone. The duties route writes the same column. */
  previousYearMassMg: z.number().int().nonnegative().nullable().optional(),
});

export const packagingSystem = z.object({
  id: z.uuid(),
  version,
  operatorId: z.string(),
  registrationNumber: z.string().nullable(),
  validFrom: day,
  validTo: day.nullable(),
  knownFromGuide: z.boolean(),
});
export type PackagingSystem = z.infer<typeof packagingSystem>;

export const packagingSystemInput = z.object({
  operatorId: z.string().trim().regex(OPERATOR_ID, 'Zwei Großbuchstaben und dreizehn Ziffern.'),
  registrationNumber: z.string().trim().max(200).nullable().optional(),
  validFrom: z.iso.date(),
  validTo: z.iso.date().nullable().optional(),
});

export const packagingSystemPatch = z.object({
  operatorId: z.string().trim().regex(OPERATOR_ID, 'Zwei Großbuchstaben und dreizehn Ziffern.').optional(),
  registrationNumber: z.string().trim().max(200).nullable().optional(),
  validFrom: z.iso.date().optional(),
  validTo: z.iso.date().nullable().optional(),
});

export const systemList = z.object({
  items: z.array(packagingSystem),
  guide: operatorGuide,
});
export type SystemList = z.infer<typeof systemList>;

export const packComponent = z.object({
  id: z.uuid(),
  name: z.string(),
  materialCode: z.string(),
  milligrams: z.number().int().nullable(),
  source: componentSource,
  validFrom: day,
  supersededAt: z.string().nullable(),
  /** False when the source is empty or the weight is missing. Such a row cannot be booked. */
  bookable: z.boolean(),
});
export type PackComponent = z.infer<typeof packComponent>;

export const packSummary = z.object({
  id: z.uuid(),
  version,
  name: z.string(),
  kind: packKind,
  sku: z.string().nullable(),
  validFrom: day,
  componentCount: z.number().int(),
  openCount: z.number().int(),
});
export type PackSummary = z.infer<typeof packSummary>;

export const packDetail = packSummary.extend({
  components: z.array(packComponent),
});
export type PackDetail = z.infer<typeof packDetail>;

export const packInput = z.object({
  name: z.string().trim().min(1).max(200),
  kind: packKind,
  sku: z.string().trim().max(80).nullable().optional(),
  validFrom: z.iso.date(),
});

export const packPatch = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  kind: packKind.optional(),
  sku: z.string().trim().max(80).nullable().optional(),
  validFrom: z.iso.date().optional(),
});

export const componentInput = z.object({
  name: z.string().trim().min(1).max(200),
  materialCode: z.string().trim().regex(/^[0-9]{5}$/),
  milligrams: z.number().int().min(0).max(1_000_000_000_000).nullable(),
  source: componentSource,
  validFrom: z.iso.date(),
});

/** A row with no source, or no weight, cannot be booked. Zero is not a weight. */
export function componentBookable(row: { source: string; milligrams: number | null }): boolean {
  return row.source !== 'none' && row.milligrams !== null && row.milligrams !== 0;
}

/** Codes the year allows. The server still calls `codeForYear` before it stores one. */
export function materialCodesForYear(year: number): readonly string[] {
  if (year >= 2019 && year <= 2026) return MATERIAL_CODES_UNTIL_2026;
  if (year >= 2027) return MATERIAL_CODES_FROM_2027;
  return [];
}

export function yearOf(isoDate: string): number {
  return Number(isoDate.slice(0, 4));
}

/**
 * Grams as typed, with the interface decimal mark, three places at most.
 * `180,000` in German is 180 grams, stored as 180000 milligrams.
 * Returns null for an empty field, and undefined when the text is not a weight.
 */
export function milligramsFromGrams(text: string, decimal: ',' | '.' = ','): number | null | undefined {
  const trimmed = text.trim().replace(/\s/g, '');
  if (!trimmed) return null;
  const other = decimal === ',' ? '.' : ',';
  if (trimmed.includes(other) || !/^\d{1,9}([.,]\d{1,3})?$/.test(trimmed)) return undefined;
  const normalised = trimmed.replace(decimal, '.');
  const [whole, frac = ''] = normalised.split('.');
  return Number(whole) * 1000 + Number(frac.padEnd(3, '0'));
}

/** Three decimal places, no thousands separator, so 180000 mg stays `180,000`. */
export function formatGrams(milligrams: number, decimal: ',' | '.' = ','): string {
  const text = (milligrams / 1000).toFixed(3);
  return decimal === ',' ? text.replace('.', ',') : text;
}

export function blankText(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}
