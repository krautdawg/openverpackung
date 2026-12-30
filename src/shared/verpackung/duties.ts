import { z } from 'zod';
import { MATERIAL_CODES_FROM_2027, MATERIAL_CODES_UNTIL_2026 } from './common.ts';

/** 1 tonne = 1 000 000 000 mg. Threshold texts use a comma and three decimals, same as the mass files. */

export const TEN_TONNES_MG = 10_000_000_000;
export const GLASS_THRESHOLD_MG = 80_000_000_000;
export const PAPER_THRESHOLD_MG = 50_000_000_000;
export const OTHER_THRESHOLD_MG = 30_000_000_000;
export const GLASS_CODE = '10000';
export const PAPER_CODE = '20000';

export const TIMING = ['year-end', 'mirror', 'unclear'] as const;
export type Timing = (typeof TIMING)[number];

/** Last year's mass against 10 tonnes. Null stays unclear and is not the small path. Exactly 10 tonnes mirrors. */
export function timingOf(previousYearMassMg: number | null): Timing {
  if (previousYearMassMg === null) return 'unclear';
  return previousYearMassMg >= TEN_TONNES_MG ? 'mirror' : 'year-end';
}

export function otherCodes(year: number): readonly string[] {
  const codes = year <= 2026 ? MATERIAL_CODES_UNTIL_2026 : MATERIAL_CODES_FROM_2027;
  return codes.filter((code) => code !== GLASS_CODE && code !== PAPER_CODE);
}

/** Tonnes with a comma and three decimals. `10_000_000_000` mg is `10,000`. The comma is the decimal mark, as in the mass files. */
export function mgToTonnesText(milligrams: number): string {
  const sign = milligrams < 0 ? '-' : '';
  const abs = Math.abs(milligrams);
  const whole = Math.floor(abs / 1_000_000_000);
  const frac = Math.floor((abs % 1_000_000_000) / 1_000_000);
  return `${sign}${whole},${String(frac).padStart(3, '0')}`;
}

/** English readers must not see the German decimal comma as a thousands separator. `80,000` tonnes is `80.000`. */
export function tonnesForReader(tonnesText: string, lang: 'de' | 'en'): string {
  return lang === 'en' ? tonnesText.replace(',', '.') : tonnesText;
}

/** Parses a tonne field. Comma is the decimal mark. Empty is unknown, not zero. */
export function tonnesToMg(text: string): number | null {
  const trimmed = text.trim().replace(/\s/g, '');
  if (!trimmed) return null;
  if (!/^\d{1,7}(,\d{1,3})?$/.test(trimmed)) return Number.NaN;
  const [whole, frac = ''] = trimmed.split(',');
  const milligrams = Number(whole) * 1_000_000_000 + Number(frac.padEnd(3, '0')) * 1_000_000;
  return Number.isSafeInteger(milligrams) ? milligrams : Number.NaN;
}

export interface StoredMass {
  materialCode: string;
  milligrams: number;
  massText: string;
}

export interface VolumeLine {
  materialCode: string;
  massMg: number;
  massText: string;
  tonnesText: string;
  limitMg: number;
  reached: boolean;
}

/** Exactly the limit is reached. One reached line is enough. Missing glass or paper counts as zero, not as unknown. */
export function volumeFromSums(year: number, sums: StoredMass[], zeroText: string) {
  const byCode = new Map(sums.map((row) => [row.materialCode, row]));
  const line = (code: string, limitMg: number): VolumeLine => {
    const found = byCode.get(code);
    const massMg = found?.milligrams ?? 0;
    return {
      materialCode: code,
      massMg,
      massText: found?.massText ?? zeroText,
      tonnesText: mgToTonnesText(massMg),
      limitMg,
      reached: massMg >= limitMg,
    };
  };
  const glass = line(GLASS_CODE, GLASS_THRESHOLD_MG);
  const paper = line(PAPER_CODE, PAPER_THRESHOLD_MG);
  const other = otherCodes(year)
    .map((code) => line(code, OTHER_THRESHOLD_MG))
    .filter((row) => row.massMg !== 0);
  return {
    year,
    glass,
    paper,
    other,
    anyReached: glass.reached || paper.reached || other.some((row) => row.reached),
    certifies: false as const,
    files: false as const,
  };
}

/** 1 June of the year after the reporting year. */
export const yearEndDue = (reportingYear: number) => `${reportingYear + 1}-06-01`;

/** The portal accepts an initial plan for `planYear` only through 31 December of the year before. */
export function planWindow(today: string, planYear: number) {
  const acceptedUntil = `${planYear - 1}-12-31`;
  return {
    year: planYear,
    acceptedUntil,
    passed: today > acceptedUntil,
    intraYearTypeCode: null as null,
  };
}

export function portalDates(today: string) {
  const year = Number(today.slice(0, 4));
  const yearEndLastDay = `${year}-06-01`;
  return {
    year,
    previousYear: year - 1,
    initialPlanLastDay: `${year}-12-31`,
    yearEndLastDay,
    yearEndPassed: today > yearEndLastDay,
    namedMay: `${year}-05-15`,
    transitionalDeadlinesShown: false as const,
  };
}

const volumeLine = z.object({
  materialCode: z.string(),
  massMg: z.number().int(),
  massText: z.string(),
  tonnesText: z.string(),
  limitMg: z.number().int(),
  reached: z.boolean(),
});

export const dutiesDto = z.object({
  today: z.string(),
  previousYear: z.number().int(),
  previousYearMassMg: z.number().int().nullable(),
  previousYearTonnesText: z.string().nullable(),
  timing: z.enum(TIMING),
  yearEndDue: z.string().nullable(),
  saysNoDuty: z.literal(false),
  mirror: z
    .object({
      dayCount: z.null(),
      reports: z.array(
        z.object({
          id: z.uuid(),
          typeCode: z.string(),
          periodFrom: z.string(),
          periodTo: z.string(),
          operatorId: z.string(),
          status: z.string(),
        }),
      ),
    })
    .nullable(),
  volume: z.object({
    year: z.number().int(),
    namedDate: z.string(),
    glass: volumeLine,
    paper: volumeLine,
    other: z.array(volumeLine),
    anyReached: z.boolean(),
    certifies: z.literal(false),
    files: z.literal(false),
  }),
  portal: z.object({
    initialPlanLastDay: z.string(),
    yearEndLastDay: z.string(),
    yearEndPassed: z.boolean(),
    transitionalDeadlinesShown: z.literal(false),
  }),
  initialPlan: z.object({
    year: z.number().int(),
    acceptedUntil: z.string(),
    passed: z.boolean(),
    intraYearTypeCode: z.null(),
  }),
});
export type DutiesDto = z.infer<typeof dutiesDto>;

export const previousYearInput = z.object({
  massMg: z.number().int().nonnegative().max(1_000_000_000_000_000).nullable(),
});

export const folderFile = z.object({
  id: z.uuid(),
  name: z.string(),
  retainUntil: z.string(),
  retentionClass: z.literal('voucher'),
  sizeBytes: z.number().int(),
  bookingYear: z.number().int().nullable(),
});

export const folderDto = z.object({
  producerRecorded: z.boolean(),
  generatesDeclaration: z.literal(false),
  saysConforms: z.literal(false),
  packs: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      files: z.array(folderFile),
    }),
  ),
});
export type FolderDto = z.infer<typeof folderDto>;

export const attachInput = z
  .object({
    fileId: z.uuid().optional(),
    year: z.number().int().min(1990).max(2200).optional(),
    reusable: z.boolean().nullable().optional(),
    generateDeclaration: z.boolean().optional(),
  })
  .refine((body) => body.generateDeclaration === true || !!body.fileId, { message: 'Eine Datei fehlt.' });

export const attachedFile = z.object({
  id: z.uuid(),
  packId: z.uuid(),
  name: z.string(),
  retainUntil: z.string(),
  retentionClass: z.literal('voucher'),
  bookingYear: z.number().int(),
  generatesDeclaration: z.literal(false),
  saysConforms: z.literal(false),
});
export type AttachedFile = z.infer<typeof attachedFile>;
