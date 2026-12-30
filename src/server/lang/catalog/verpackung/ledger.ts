/** Server copy of the ledger catalog. Wired by L6; see HANDOFF-l3.md. */
const de = {
  'verpackung.ledger.title': 'Mengen',
  'verpackung.ledger.open': 'Offene Punkte',
  'problem.year-required.title': 'Welches Datum das Jahr bestimmt, ist nicht gewählt.',
  'problem.year-required.detail': 'Die App rät das Jahr nicht.',
  'problem.foreign-stays-out.title': 'Ein anderes Zielland bleibt in beiden Dateien draußen.',
  'problem.foreign-stays-out.detail': 'Die App bucht diese Sendung nicht.',
  'problem.missing-weight.title': 'Ohne Gewicht entsteht keine Buchung.',
  'problem.already-decided.title': 'Dieser Punkt ist schon entschieden.',
  'problem.mass-text.title': 'Die Menge braucht drei Nachkommastellen und ein Komma.',
  'problem.mass-text.detail': 'Zum Beispiel 0,018.',
  'problem.system-required.title': 'Ein zweites System braucht eine Zuordnung, sonst bleibt die Datei zu.',
  'problem.not-in-version-1.title': 'Die unterjährige Meldung schreibt Version 1 nicht.',
  'problem.not-in-version-1.detail': 'HMM1 ist im Schema gültig. Version 1 schreibt den Code nicht.',
};
const en: Record<keyof typeof de, string> = {
  'verpackung.ledger.title': 'Quantities',
  'verpackung.ledger.open': 'Open points',
  'problem.year-required.title': 'Which date sets the year has not been chosen.',
  'problem.year-required.detail': 'The app does not guess the year.',
  'problem.foreign-stays-out.title': 'A destination other than Germany stays out of both files.',
  'problem.foreign-stays-out.detail': 'The app does not book that shipment.',
  'problem.missing-weight.title': 'Without a weight there is no booking.',
  'problem.already-decided.title': 'This point is already decided.',
  'problem.mass-text.title': 'The quantity needs three decimal places and a comma.',
  'problem.mass-text.detail': 'For example 0,018.',
  'problem.system-required.title': 'A second system needs an assignment, or the file stays closed.',
  'problem.not-in-version-1.title': 'Version 1 does not write the intra-year report.',
  'problem.not-in-version-1.detail': 'HMM1 is valid in the schema. Version 1 does not write the code.',
};
export const ledger = { de, en };
