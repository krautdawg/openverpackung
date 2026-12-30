import { describe, expect, it } from 'vitest';
import {
  GLASS_THRESHOLD_MG,
  OTHER_THRESHOLD_MG,
  PAPER_THRESHOLD_MG,
  TEN_TONNES_MG,
  mgToTonnesText,
  planWindow,
  timingOf,
  tonnesToMg,
  volumeFromSums,
  yearEndDue,
} from '../../../src/shared/verpackung/duties.ts';
import { volumeForYear } from '../../../src/server/verpackung/thresholds.ts';

describe('timing against 10 tonnes', () => {
  it('treats unknown as unclear, not as the year-end path', () => {
    expect(timingOf(null)).toBe('unclear');
    expect(yearEndDue(2027)).toBe('2028-06-01');
  });

  it('uses the year-end path under 10 tonnes, including zero', () => {
    expect(timingOf(0)).toBe('year-end');
    expect(timingOf(TEN_TONNES_MG - 1)).toBe('year-end');
    expect(timingOf(1_000_000_000)).toBe('year-end');
  });

  it('mirrors at exactly 10 tonnes and above', () => {
    expect(timingOf(TEN_TONNES_MG)).toBe('mirror');
    expect(timingOf(TEN_TONNES_MG + 1)).toBe('mirror');
  });
});

describe('volume thresholds', () => {
  it('marks exactly 80 tonnes of glass as reached and offers no filing', () => {
    const volume = volumeForYear(2025, [{ materialCode: '10000', milligrams: GLASS_THRESHOLD_MG }]);
    expect(volume.glass.reached).toBe(true);
    expect(volume.glass.tonnesText).toBe('80,000');
    expect(volume.glass.massText).toBe('80000,000');
    expect(volume.anyReached).toBe(true);
    expect(volume.certifies).toBe(false);
    expect(volume.files).toBe(false);
  });

  it('keeps glass under 80 tonnes unreached', () => {
    const volume = volumeForYear(2025, [{ materialCode: '10000', milligrams: GLASS_THRESHOLD_MG - 1 }]);
    expect(volume.glass.reached).toBe(false);
    expect(volume.anyReached).toBe(false);
  });

  it('reaches the paper line at exactly 50 tonnes, and one line is enough', () => {
    const volume = volumeForYear(2025, [{ materialCode: '20000', milligrams: PAPER_THRESHOLD_MG }]);
    expect(volume.paper.reached).toBe(true);
    expect(volume.glass.reached).toBe(false);
    expect(volume.anyReached).toBe(true);
  });

  it('reaches each other material on its own at exactly 30 tonnes', () => {
    const volume = volumeForYear(2025, [{ materialCode: '50000', milligrams: OTHER_THRESHOLD_MG }]);
    expect(volume.other).toEqual([expect.objectContaining({ materialCode: '50000', reached: true })]);
    expect(volume.anyReached).toBe(true);
  });

  it('does not count a code that does not belong to the year', () => {
    const volume = volumeForYear(2025, [{ materialCode: '68000', milligrams: OTHER_THRESHOLD_MG }]);
    expect(volume.other).toEqual([]);
    expect(volume.anyReached).toBe(false);
  });

  it('shows a stored zero without calling the mass unknown', () => {
    const volume = volumeFromSums(2025, [], '0,000');
    expect(volume.glass.massMg).toBe(0);
    expect(volume.glass.reached).toBe(false);
  });
});

describe('portal dates', () => {
  it('points a January plan for the running year at the expired 31 December and writes no type code', () => {
    const plan = planWindow('2026-01-02', 2026);
    expect(plan.acceptedUntil).toBe('2025-12-31');
    expect(plan.passed).toBe(true);
    expect(plan.intraYearTypeCode).toBeNull();
  });

  it('still accepts an initial plan for the following year on 29 December', () => {
    const plan = planWindow('2026-12-29', 2027);
    expect(plan.acceptedUntil).toBe('2026-12-31');
    expect(plan.passed).toBe(false);
    expect(plan.intraYearTypeCode).toBeNull();
  });
});

describe('tonne text', () => {
  it('round-trips 1,000 and 10,000 tonnes', () => {
    expect(mgToTonnesText(1_000_000_000)).toBe('1,000');
    expect(tonnesToMg('1,000')).toBe(1_000_000_000);
    expect(tonnesToMg('10,000')).toBe(TEN_TONNES_MG);
    expect(tonnesToMg('')).toBeNull();
    expect(tonnesToMg('10.000')).toBeNaN();
  });
});
