/** Report vocabulary shared by the API and the pages. Mass text is stored; nothing here rounds. */

export const FULL_REPORT_TYPES = ['HPM1', 'HJM1', 'HAM1'] as const;
export type ReportEffect = 'replaces' | 'adds';

/** HPM1, HJM1 and HAM1 replace. HNM1 adds. The type is never rewritten into the other. */
export function reportEffect(typeCode: string): ReportEffect | null {
  if (typeCode === 'HNM1') return 'adds';
  if ((FULL_REPORT_TYPES as readonly string[]).includes(typeCode)) return 'replaces';
  return null;
}

/** 10 tonnes in milligrams. A stored previous year under this is not "no duty". */
export const TEN_TONNES_MG = 10_000_000_000;

export function underTenTonnes(milligrams: number | null): boolean {
  return milligrams !== null && milligrams < TEN_TONNES_MG;
}

export const MATERIAL_LABEL: Record<string, { de: string; en: string }> = {
  '10000': { de: 'Glas', en: 'Glass' },
  '20000': { de: 'Papier', en: 'Paper' },
  '30000': { de: 'Eisenmetalle', en: 'Ferrous metals' },
  '40000': { de: 'Aluminium', en: 'Aluminium' },
  '50000': { de: 'Kunststoff', en: 'Plastic' },
  '60000': { de: 'Getränkekarton', en: 'Beverage carton' },
  '68000': { de: 'Flüssigkeitskarton', en: 'Liquid packaging board' },
  '70000': { de: 'Sonstige Verbunde', en: 'Other composites' },
  '80000': { de: 'Sonstiges', en: 'Other' },
};

export function materialLabel(code: string, lang: 'de' | 'en'): string {
  return MATERIAL_LABEL[code]?.[lang] ?? code;
}

export interface ReportLineDto {
  materialCode: string;
  massText: string;
  milligramsRaw: number;
  milligramsRounded: number;
}

export interface ReportDto {
  id: string;
  year: number;
  typeCode: 'HPM1' | 'HJM1' | 'HNM1' | 'HAM1';
  effect: ReportEffect;
  periodFrom: string;
  periodTo: string;
  systemId: string;
  operatorId: string;
  /** Visual check beside the operator id. Not an XML element. */
  registrationNumber: string | null;
  status: 'draft' | 'exported';
  exportedAt: string | null;
  confirmedAt: string | null;
  lines: ReportLineDto[];
  /** True once both files were written from the same stored lines. */
  filesSame: boolean;
}

export interface ReportSystemDto {
  id: string;
  operatorId: string;
  registrationNumber: string | null;
}

export interface ReportsPayload {
  reports: ReportDto[];
  systems: ReportSystemDto[];
  previousYearMassMg: number | null;
}
