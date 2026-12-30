import { MATERIAL_CODES_FROM_2027, MATERIAL_CODES_UNTIL_2026, REPORT_TYPE } from '../../shared/verpackung/common.ts';
import { Problem } from '../http/problem.ts';

/** Material code allowed for that reporting year. The XSD lists 60000 and 68000 together; the year decides. */
export function codeForYear(year: number, code: string): boolean {
  if (year >= 2019 && year <= 2026) return (MATERIAL_CODES_UNTIL_2026 as readonly string[]).includes(code);
  if (year >= 2027) return (MATERIAL_CODES_FROM_2027 as readonly string[]).includes(code);
  return false;
}

export function assertCodeForYear(year: number, code: string) {
  if (!codeForYear(year, code)) {
    throw new Problem(422, 'code-not-for-year', 'Dieser Materialcode gilt in diesem Jahr nicht.', '60000 gilt bis 2026, 68000 ab 2027. 39000, 49000 und 79000 bleiben draußen.');
  }
}

/**
 * HMM1 matches the saved XSD pattern H[PMJNA]M1. Version 1 does not write it because the product left the intra-year file out.
 * The refusal names that limit. It is not a schema error.
 */
export function refuseReportType(code: string) {
  if (code === 'HMM1') {
    throw new Problem(422, 'not-in-version-1', 'Die unterjährige Meldung schreibt Version 1 nicht.', 'HMM1 ist im Schema gültig. Version 1 schreibt den Code nicht.');
  }
  if (!(REPORT_TYPE as readonly string[]).includes(code)) {
    throw new Problem(422, 'unknown-report-type', 'Diesen Meldungstyp gibt es nicht.');
  }
}
