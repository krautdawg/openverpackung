/** Server texts for packs. Wired when the server catalog index imports this file. */
const de = {
  'verpackung.packs.title': 'Packungen',
  'verpackung.packs.detail': 'Packung',
  'verpackung.settings.title': 'Verpackung',
  'problem.code-not-for-year.title': 'Dieser Materialcode gilt in diesem Jahr nicht.',
  'problem.code-not-for-year.detail': '60000 gilt bis 2026, 68000 ab 2027. 39000, 49000 und 79000 bleiben draußen.',
  'problem.operator-id.title': 'Die Systembetreiber-ID muss zwei Großbuchstaben und dreizehn Ziffern haben.',
  'problem.operator-id.detail': 'Die App erfindet keine Nummer. Trag die ID aus dem Vertrag ein.',
  'problem.system-exists.title': 'Dieses System ist schon eingetragen.',
  'problem.pack-not-shipping.title': 'Die Standard-Versandpackung muss eine Versandpackung sein.',
  'problem.default-shipping-pack.title': 'Diese Packung ist die Standard-Versandpackung. Wähl zuerst eine andere.',
  'problem.period.title': 'Das Ende liegt vor dem Anfang.',
};

const en: Record<keyof typeof de, string> = {
  'verpackung.packs.title': 'Packs',
  'verpackung.packs.detail': 'Pack',
  'verpackung.settings.title': 'Packaging',
  'problem.code-not-for-year.title': 'This material code does not apply in this year.',
  'problem.code-not-for-year.detail': '60000 applies through 2026, 68000 from 2027. 39000, 49000 and 79000 stay out.',
  'problem.operator-id.title': 'The system operator ID needs two capital letters and thirteen digits.',
  'problem.operator-id.detail': 'The app does not invent a number. Enter the ID from the contract.',
  'problem.system-exists.title': 'This system is already recorded.',
  'problem.pack-not-shipping.title': 'The default shipping pack must be a shipping pack.',
  'problem.default-shipping-pack.title': 'This pack is the default shipping pack. Choose another one first.',
  'problem.period.title': 'The end is before the start.',
};

export const packs = { de, en };
