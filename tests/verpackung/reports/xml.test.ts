import { describe, expect, it } from 'vitest';
import { sheetCells, renderSheet } from '../../../src/server/verpackung/sheet.ts';
import { writeXml, xmlCharsetOk } from '../../../src/server/verpackung/xml.ts';
import { Problem } from '../../../src/server/http/problem.ts';

describe('report files', () => {
  it('writes the stored mass text and does not recalculate', () => {
    const xml = writeXml({
      typeCode: 'HJM1',
      periodFrom: '2027-01-01',
      periodTo: '2027-12-31',
      operatorId: 'DE0000000000001',
      lines: [{ materialCode: '10000', massText: '9,999' }],
    });
    expect(xml.subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]));
    const text = xml.subarray(3).toString('utf8');
    expect(text).toContain('<VersionNoInterface>1.0</VersionNoInterface>');
    expect(text).toContain('<PackagingTypeCode>V</PackagingTypeCode>');
    expect(text).toContain('<Mass>9,999</Mass>');
    expect(text).not.toContain('Registrierung');
    expect(sheetCells({
      periodFrom: '2027-01-01',
      periodTo: '2027-12-31',
      operatorId: 'DE0000000000001',
      registrationNumber: 'BEISPIEL-NICHT-ECHT',
      typeCode: 'HJM1',
      lines: [{ materialCode: '10000', massText: '9,999' }],
    })[0]).toMatchObject({ massText: '9,999', registrationNumber: 'BEISPIEL-NICHT-ECHT' });
  });

  it('refuses HMM1 as a product limit and refuses a character outside Latin-1, Latin-2 and Latin-3', () => {
    expect(xmlCharsetOk('ŁĦä')).toBe(true);
    expect(xmlCharsetOk('Ω')).toBe(false);
    expect(() => writeXml({
      typeCode: 'HMM1',
      periodFrom: '2027-01-01',
      periodTo: '2027-12-31',
      operatorId: 'DE0000000000001',
      lines: [{ materialCode: '10000', massText: '0,001' }],
    })).toThrow(Problem);
    try {
      writeXml({ typeCode: 'HMM1', periodFrom: '2027-01-01', periodTo: '2027-12-31', operatorId: 'DE0000000000001', lines: [{ materialCode: '10000', massText: '0,001' }] });
    } catch (error) {
      expect(error).toMatchObject({ type: 'not-in-version-1' });
      expect(String((error as Problem).detail)).toContain('Schema gültig');
      expect(String((error as Problem).message)).not.toMatch(/Schema/);
    }
  });

  it('prints the stored mass in the sheet', async () => {
    const pdf = await renderSheet({
      periodFrom: '2027-01-01',
      periodTo: '2027-12-31',
      operatorId: 'DE0000000000001',
      registrationNumber: 'BEISPIEL-NICHT-ECHT',
      typeCode: 'HJM1',
      lines: [{ materialCode: '68000', massText: '0,013' }],
    });
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
    const text = pdf.toString('latin1').replace(/<([0-9A-Fa-f]+)>/g, (_m, hex: string) => Buffer.from(hex, 'hex').toString('latin1')).replace(/ -?\d+(?:\.\d+)? /g, '');
    expect(text).toContain('0,013');
    expect(text).toContain('BEISPIEL-NICHT-ECHT');
  });
});
