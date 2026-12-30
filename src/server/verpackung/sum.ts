import { roundKg, type RoundedMass } from './round.ts';

export interface SumRow {
  materialCode: string;
  milligrams: number;
}

export interface StoredSum extends RoundedMass {
  materialCode: string;
  milligramsRaw: number;
}

/** Sum milligrams per material, then round once. A rounded zero is omitted: both files skip a zero line. */
export function storedSum(rows: SumRow[]): StoredSum[] {
  const raw = new Map<string, number>();
  for (const row of rows) raw.set(row.materialCode, (raw.get(row.materialCode) ?? 0) + row.milligrams);
  return [...raw.entries()]
    .map(([materialCode, milligramsRaw]) => ({ materialCode, milligramsRaw, ...roundKg(milligramsRaw) }))
    .filter((row) => row.milligrams !== 0)
    .sort((a, b) => a.materialCode.localeCompare(b.materialCode));
}
