/**
 * English problem texts for this lane. The server language index does not import this file yet.
 * See HANDOFF-l4.md. German titles are thrown from the route and stay the default.
 */
const de = {
  'problem.not-in-version-1.title': 'Die unterjährige Meldung schreibt Version 1 nicht.',
  'problem.not-in-version-1.detail': 'HMM1 ist im Schema gültig. Version 1 schreibt den Code nicht.',
  'problem.nothing-to-add.title': 'Ein Nachtrag addiert zu einer ausgegebenen Vollmeldung.',
  'problem.second-system.title': 'Es gibt ein zweites System, und nicht jede Buchung ist einem System zugeordnet.',
  'problem.quantity-mismatch.title': 'Die getippte Menge weicht von der gespeicherten Summe ab.',
  'problem.acknowledge-required.title': 'Die Datei wird erst nach ausdrücklicher Wahl geschrieben.',
  'problem.not-confirmed.title': 'Die Datei gibt es erst, wenn eine Person sie im Browser bestätigt hat.',
  'problem.empty-report.title': 'Es gibt keine Menge, die in die Datei gehört.',
  'problem.charset.title': 'Die LUCID-Datei nimmt dieses Zeichen nicht auf.',
};

const en: Record<keyof typeof de, string> = {
  'problem.not-in-version-1.title': 'Version 1 does not write the intra-year report.',
  'problem.not-in-version-1.detail': 'HMM1 is valid in the schema. Version 1 does not write the code.',
  'problem.nothing-to-add.title': 'A supplement adds to an issued full report.',
  'problem.second-system.title': 'There is a second system, and not every booking is assigned to a system.',
  'problem.quantity-mismatch.title': 'The typed quantity does not match the stored sum.',
  'problem.acknowledge-required.title': 'The file is written only after an explicit choice.',
  'problem.not-confirmed.title': 'The file exists only after a person has confirmed it in the browser.',
  'problem.empty-report.title': 'There is no quantity that belongs in the file.',
  'problem.charset.title': 'The LUCID file does not take this character.',
};

export const reports = { de, en };
