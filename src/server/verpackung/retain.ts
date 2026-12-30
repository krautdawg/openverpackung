import type { ProducerStatus } from '../db.ts';

/**
 * App retention so a voucher is not deleted early. Not a legal classification.
 * Ten years from 31 December of the booking year when reuse is recorded or the kind is unclear, otherwise five,
 * and only the shorter date when the producer status is recorded_yes and reuse is recorded as no.
 */
export function retainUntil(bookingYear: number, producerStatus: ProducerStatus, reusable: boolean | null): string {
  const years = producerStatus === 'recorded_yes' && reusable === false ? 5 : 10;
  return `${bookingYear + years}-12-31`;
}
