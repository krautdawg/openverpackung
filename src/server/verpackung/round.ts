/** One rounding, half away from zero, to 0.001 kg (1000 mg). Lanes call this and do not reimplement it. */

export interface RoundedMass {
  milligrams: number;
  /** Three decimal places, comma as the decimal mark, same text in the sheet and the XML. */
  massText: string;
}

export function roundKg(milligrams: number): RoundedMass {
  if (!Number.isFinite(milligrams) || !Number.isInteger(milligrams)) {
    throw new Error('roundKg expects whole milligrams');
  }
  const sign = milligrams < 0 ? -1 : 1;
  const abs = Math.abs(milligrams);
  const units = Math.floor(abs / 1000);
  const remainder = abs % 1000;
  const rounded = (remainder >= 500 ? units + 1 : units) * 1000 * sign;
  const kilos = Math.abs(rounded) / 1_000_000;
  const text = kilos.toFixed(3).replace('.', ',');
  return { milligrams: rounded, massText: rounded < 0 ? `-${text}` : text };
}
