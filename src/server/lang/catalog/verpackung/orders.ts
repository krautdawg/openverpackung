/** Order and import texts. German is the source. */
const de = {
  'verpackung.orders.title': 'Aufträge',
  'verpackung.import.title': 'Einlesen',
  'verpackung.import.unreadable': 'Die Datei lässt sich nicht lesen.',
  'verpackung.import.empty': 'Die Datei hat keine Zeilen.',
  'verpackung.import.missing': 'Einlesen nicht gefunden.',
  'verpackung.import.undone': 'Diese Übernahme ist schon zurückgenommen.',
  'verpackung.import.undoExported': 'Die Rücknahme geht nicht.',
  'verpackung.import.undoExportedDetail': 'Die Buchung steckt in der ausgegebenen Meldung {report}.',
  'verpackung.orders.missing': 'Auftrag nicht gefunden.',
};

const en: Record<keyof typeof de, string> = {
  'verpackung.orders.title': 'Orders',
  'verpackung.import.title': 'Import',
  'verpackung.import.unreadable': 'The file cannot be read.',
  'verpackung.import.empty': 'The file has no rows.',
  'verpackung.import.missing': 'Import not found.',
  'verpackung.import.undone': 'This import was already undone.',
  'verpackung.import.undoExported': 'The undo was refused.',
  'verpackung.import.undoExportedDetail': 'The booking is in the issued report {report}.',
  'verpackung.orders.missing': 'Order not found.',
};

export const orders = { de, en };
