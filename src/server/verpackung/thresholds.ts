import { codeForYear } from './codes.ts';
import { roundKg } from './round.ts';
import { storedSum } from './sum.ts';
import { volumeFromSums, type StoredMass } from '../../shared/verpackung/duties.ts';

/**
 * Volume-declaration lines from stored booking milligrams.
 * The year decides which material code counts. Rounding is `roundKg`, once per material, for the displayed kilogram text.
 * The threshold itself compares the raw milligrams, so exactly 80, 50 or 30 tonnes is reached.
 */
export function volumeForYear(year: number, rows: { materialCode: string; milligrams: number }[]) {
  const allowed = rows.filter((row) => codeForYear(year, row.materialCode));
  const sums = storedSum(allowed);
  const zero = roundKg(0);
  const masses: StoredMass[] = sums.map((row) => ({
    materialCode: row.materialCode,
    milligrams: row.milligramsRaw,
    massText: roundKg(row.milligramsRaw).massText,
  }));
  return volumeFromSums(year, masses, zero.massText);
}
