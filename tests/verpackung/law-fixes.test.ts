import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blockingKinds } from '../../src/server/verpackung/import/apply.ts';
import { codeForYear } from '../../src/server/verpackung/codes.ts';
import { duties as serverDuties } from '../../src/server/lang/catalog/verpackung/duties.ts';
import { GLASS_THRESHOLD_MG, mgToTonnesText, portalDates, tonnesForReader } from '../../src/shared/verpackung/duties.ts';
import { financialStatusHeldOut } from '../../src/shared/verpackung/orders.ts';
import { MATERIAL_LABEL } from '../../src/shared/verpackung/reports.ts';
import { text } from '../../src/web/lang/index.ts';
import { duties } from '../../src/web/lang/catalog/verpackung/duties.ts';
import { ledger } from '../../src/web/lang/catalog/verpackung/ledger.ts';

const deOrder = { orderedOn: '2026-03-02', shippedOn: '2026-03-02', destinationCountry: 'DE', yearUnclear: false };

describe('ledger material names', () => {
  it('matches the sheet catalogue and still gates 60000 and 68000 by year', () => {
    for (const code of ['50000', '60000', '68000', '70000', '80000'] as const) {
      const label = MATERIAL_LABEL[code];
      if (!label) throw new Error(code);
      expect(ledger.de[`verpackung.ledger.material.${code}`]).toBe(label.de);
      expect(ledger.en[`verpackung.ledger.material.${code}`]).toBe(label.en);
    }
    expect(ledger.de['verpackung.ledger.material.60000']).not.toBe('Kunststoff');
    expect(ledger.en['verpackung.ledger.material.60000']).not.toBe('Plastic');
    expect(ledger.de['verpackung.ledger.material.70000']).toBe('Sonstige Verbunde');
    expect(ledger.de['verpackung.ledger.material.80000']).toBe('Sonstiges');
    expect(codeForYear(2026, '60000')).toBe(true);
    expect(codeForYear(2026, '68000')).toBe(false);
    expect(codeForYear(2027, '60000')).toBe(false);
    expect(codeForYear(2027, '68000')).toBe(true);
  });
});

describe('user guide material sentence', () => {
  it('does not put a plastic mass on 60000 or 68000', () => {
    const line = readFileSync('docs/anleitung.md', 'utf8').split('\n').find((row) => row.includes('50000 Kunststoffe'));
    expect(line).toContain('60000 Getränkekarton');
    expect(line).toContain('68000 Flüssigkeitskarton');
    expect(line).not.toMatch(/60000[^.\n]*Kunststoff|Kunststoff[^.\n]*60000/);
    expect(line).not.toMatch(/für Kunststoff `60000`/);
    expect(line).not.toMatch(/lizenziert|zulässig|compliant/i);
  });
});

describe('English completeness tonnes', () => {
  it('does not contain 80,000 as a tonne count', () => {
    const rule = text('en', 'verpackung.duties.volume.rule');
    expect(rule).not.toContain('80,000');
    expect(rule).not.toContain('50,000');
    expect(rule).not.toContain('30,000');
    expect(rule).toContain('80 tonnes');
    expect(serverDuties.en['verpackung.duties.volume.rule']).toBe(rule);
    expect(text('de', 'verpackung.duties.volume.rule')).toContain('80,000');
    const stored = text('en', 'verpackung.duties.volume.stored', {
      tonnes: tonnesForReader(mgToTonnesText(GLASS_THRESHOLD_MG), 'en'),
      kg: '80000,000',
    });
    expect(stored).not.toContain('80,000');
    expect(stored).toContain('80.000 tonnes');
    expect(readFileSync('src/web/pages/verpackung/duties/Duties.tsx', 'utf8')).toContain('tonnesForReader');
  });
});

describe('cancelled German orders', () => {
  it('stays out like an undecided refund and does not treat a partial refund as one', () => {
    for (const financialStatus of ['cancelled', 'canceled', 'voided', 'Cancelled', ' voided ']) {
      expect(blockingKinds({ ...deOrder, financialStatus }), financialStatus).toContain('refund');
      expect(financialStatusHeldOut(financialStatus), financialStatus).toBe(true);
    }
    expect(blockingKinds({ ...deOrder, financialStatus: 'refunded' })).toEqual(['refund']);
    expect(blockingKinds({ ...deOrder, financialStatus: 'partially_refunded' })).toEqual([]);
    expect(financialStatusHeldOut('partially_refunded')).toBe(false);
    expect(blockingKinds({ ...deOrder, financialStatus: 'paid' })).toEqual([]);
  });
});

describe('year-end portal date', () => {
  it('marks 1 June as passed on 29 December without inventing another date', () => {
    const past = portalDates('2026-12-29');
    expect(past.yearEndLastDay).toBe('2026-06-01');
    expect(past.yearEndPassed).toBe(true);
    const open = portalDates('2026-06-01');
    expect(open.yearEndLastDay).toBe('2026-06-01');
    expect(open.yearEndPassed).toBe(false);
    const passed = duties.de['verpackung.duties.portal.yearEnd.passed'];
    expect(passed).toContain('{date}');
    expect(passed).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(passed).not.toContain('nimmt das Portal bis');
    expect(duties.en['verpackung.duties.portal.yearEnd.passed']).toContain('That day has passed');
    const page = readFileSync('src/web/pages/verpackung/duties/Duties.tsx', 'utf8');
    expect(page).toContain('verpackung.duties.portal.yearEnd.passed');
    expect(page).toContain('yearEndPassed');
  });
});
