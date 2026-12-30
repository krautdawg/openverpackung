/** Column headers the quantity calculation does not need. Dropped before a row reaches the database. */

/**
 * A header is personal when, ignoring case, punctuation and underscores, it is or contains
 * a personal field: name, email, mail, phone, telefon, handy, mobile, street, strasse, address.
 * `Name` alone is the documented order-number header, not a customer name.
 */
const PERSONAL = /name|email|mail|phone|telefon|handy|mobile|street|strasse|address|adresse|anschrift/;

function comparable(header: string): string {
  return header.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '');
}

export function isPersonalColumn(header: string): boolean {
  const key = header.replace(/^\uFEFF/, '').trim();
  if (/^name$/i.test(key)) return false;
  return PERSONAL.test(comparable(key));
}

/** Keeps quantity columns and drops name, e-mail, phone and street columns. The import itself is not here. */
export function dropPersonalColumns(row: Record<string, unknown>): Record<string, unknown> {
  const kept: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (isPersonalColumn(key)) continue;
    kept[key] = value;
  }
  return kept;
}
