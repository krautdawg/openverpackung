import { OPERATOR_ID, type OperatorGuide } from '../../shared/verpackung/packs.ts';
import { Problem } from '../http/problem.ts';

/**
 * Table 2.3.4 of the XML guide, version 1.3 of 12 August 2026, read 28 December 2026.
 * A snapshot from that file, not a closed legal list, and not a number the app invented.
 * Source: https://www.verpackungsregister.org/fileadmin/files/LUCID/Anleitung_XML_Datenmeldung.pdf
 */
export const OPERATOR_GUIDE: OperatorGuide = {
  title: 'Anleitung XML Datenmeldung',
  version: '1.3',
  issuedOn: '2026-08-12',
  readOn: '2026-12-28',
  url: 'https://www.verpackungsregister.org/fileadmin/files/LUCID/Anleitung_XML_Datenmeldung.pdf',
  section: '2.3.4',
  closedLegalList: false,
  rows: [
    { name: 'Interzero Circular Solutions Germany GmbH', operatorId: 'DE6005779374130' },
    { name: 'Reclay Systems GmbH', operatorId: 'DE6005973594801' },
    { name: 'RKD Recycling Kontor Dual GmbH & Co. KG', operatorId: 'DE6006382012686' },
    { name: 'Der Grüne Punkt – Duales System Deutschland GmbH', operatorId: 'DE6004919627351' },
    { name: 'Landbell AG für Rückhol-Systeme', operatorId: 'DE6005906579671' },
    { name: 'Noventiz Dual GmbH', operatorId: 'DE6005959764031' },
    { name: 'Zentek GmbH & Co. KG', operatorId: 'DE6007094250999' },
    { name: 'Veolia Umweltservice Dual GmbH', operatorId: 'DE6007086225568' },
    { name: 'ELS Europäische LizenzierungsSysteme GmbH', operatorId: 'DE6007168805143' },
    { name: 'BellandVision GmbH', operatorId: 'DE6004738522858' },
    { name: 'PreZero Dual GmbH', operatorId: 'DE6004844021815' },
    { name: 'EKO-PUNKT GmbH & Co. KG', operatorId: 'DE6007780383579' },
    { name: 'Recycling Dual GmbH', operatorId: 'DE6257129182400' },
    { name: 'Interzero Recycling Alliance GmbH // Lizenzero', operatorId: 'DE6161328237553' },
  ],
};

const GUIDE_IDS = new Set(OPERATOR_GUIDE.rows.map((row) => row.operatorId));

export function knownOperator(operatorId: string): boolean {
  return GUIDE_IDS.has(operatorId);
}

/** The schema pattern. An id that fails it is refused. The app does not invent a replacement. */
export function assertOperatorId(operatorId: string) {
  if (!OPERATOR_ID.test(operatorId)) {
    throw new Problem(422, 'operator-id', 'Die Systembetreiber-ID muss zwei Großbuchstaben und dreizehn Ziffern haben.', 'Die App erfindet keine Nummer. Trag die ID aus dem Vertrag ein.');
  }
}

/**
 * Profile number and system registration numbers, compared as typed text.
 * One number, or none, is not a disagreement. This is not a check against a register.
 */
export function registrationDisagrees(profileNumber: string | null, systemNumbers: (string | null)[]): boolean {
  const values = [profileNumber, ...systemNumbers].map((value) => value?.trim() || null).filter((value): value is string => value !== null);
  return new Set(values).size > 1;
}
