import { REPORT_TYPE } from '../../shared/verpackung/common.ts';
import { Problem } from '../http/problem.ts';

/**
 * LUCID data file. Copies `massText`. Does not round and does not read bookings.
 * HMM1 is a valid XSD pattern (`H[PMJNA]M1`). Version 1 still does not write it.
 */

export interface XmlLine {
  materialCode: string;
  /** Stored text, comma, three decimal places. Not recomputed here. */
  massText: string;
}

export interface XmlInput {
  typeCode: string;
  periodFrom: string;
  periodTo: string;
  operatorId: string;
  lines: XmlLine[];
}

const MASS = /^-?\d{1,15},\d{3}$/;
const OPERATOR = /^[A-Z]{2}[0-9]{13}$/;

/** ISO-8859-2 and ISO-8859-3 code points that are not already in Latin-1. */
const LATIN_EXTRA = new Set<number>([
  0x0102, 0x0103, 0x0104, 0x0105, 0x0106, 0x0107, 0x0108, 0x0109, 0x010a, 0x010b,
  0x010c, 0x010d, 0x010e, 0x010f, 0x0110, 0x0111, 0x0118, 0x0119, 0x011a, 0x011b,
  0x011c, 0x011d, 0x011e, 0x011f, 0x0120, 0x0121, 0x0124, 0x0125, 0x0126, 0x0127,
  0x0130, 0x0131, 0x0134, 0x0135, 0x0139, 0x013a, 0x013d, 0x013e, 0x0141, 0x0142,
  0x0143, 0x0144, 0x0147, 0x0148, 0x0150, 0x0151, 0x0154, 0x0155, 0x0158, 0x0159,
  0x015a, 0x015b, 0x015e, 0x015f, 0x0160, 0x0161, 0x0162, 0x0163, 0x0164, 0x0165,
  0x016c, 0x016d, 0x016e, 0x016f, 0x0170, 0x0171, 0x0179, 0x017a, 0x017b, 0x017c,
  0x017d, 0x017e, 0x02c7, 0x02d8, 0x02d9, 0x02db, 0x02dd,
]);

/** Latin-1, Latin-2 or Latin-3, and a character XML 1.0 can carry. */
export function xmlCharsetOk(value: string): boolean {
  for (const ch of value) {
    const cp = ch.codePointAt(0)!;
    if (cp === 0x09 || cp === 0x0a || cp === 0x0d) continue;
    if (cp >= 0x20 && cp <= 0xff) continue;
    if (LATIN_EXTRA.has(cp)) continue;
    return false;
  }
  return true;
}

function assertText(value: string, field: string) {
  if (!xmlCharsetOk(value)) {
    throw new Problem(422, 'charset', 'Die LUCID-Datei nimmt dieses Zeichen nicht auf.', `${field}: erlaubt sind Latin-1, Latin-2 und Latin-3.`);
  }
}

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);
}

/**
 * UTF-8 with BOM, elements in XSD order. Registration number is not an element.
 * A zero line is the caller's job: this writes the lines it is given.
 */
export function writeXml(input: XmlInput): Buffer {
  if (input.typeCode === 'HMM1') {
    throw new Problem(422, 'not-in-version-1', 'Die unterjährige Meldung schreibt Version 1 nicht.', 'HMM1 ist im Schema gültig. Version 1 schreibt den Code nicht.');
  }
  if (!(REPORT_TYPE as readonly string[]).includes(input.typeCode)) {
    throw new Problem(422, 'unknown-report-type', 'Diesen Meldungstyp gibt es nicht.');
  }
  if (input.lines.length === 0) {
    throw new Problem(422, 'empty-report', 'Es gibt keine Menge, die in die Datei gehört.', 'Eine Nullzeile wird nicht geschrieben.');
  }
  assertText(input.operatorId, 'SystemOperatorID');
  if (!OPERATOR.test(input.operatorId)) {
    throw new Problem(422, 'bad-operator', 'Die Systemkennung hat nicht die Form aus zwei Buchstaben und 13 Ziffern.');
  }
  for (const line of input.lines) {
    assertText(line.materialCode, 'MaterialCode');
    assertText(line.massText, 'Mass');
    if (!MASS.test(line.massText)) {
      throw new Problem(422, 'bad-mass', 'Die gespeicherte Masse hat nicht Komma und drei Nachkommastellen.', line.massText);
    }
  }
  const materials = input.lines.map((line) => `        <Material><MaterialCode>${esc(line.materialCode)}</MaterialCode><Mass>${esc(line.massText)}</Mass></Material>`).join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<Root>
  <VersionNoInterface>1.0</VersionNoInterface>
  <PackagingTypeCode>V</PackagingTypeCode>
  <TypeOfReportCode>${esc(input.typeCode)}</TypeOfReportCode>
  <ReportingPeriodFrom>${esc(input.periodFrom)}</ReportingPeriodFrom>
  <ReportingPeriodTo>${esc(input.periodTo)}</ReportingPeriodTo>
  <ListOfSystemOperators>
    <SystemOperator>
      <SystemOperatorID>${esc(input.operatorId)}</SystemOperatorID>
      <ListOfMaterials>
${materials}
      </ListOfMaterials>
    </SystemOperator>
  </ListOfSystemOperators>
</Root>
`;
  return Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(body, 'utf8')]);
}
