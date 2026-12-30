import { inflateRawSync } from 'node:zlib';
import { readXlsx } from '../../../shared/xlsx.ts';
import { countryCode, yearOf, type OrderField, type RowError } from '../../../shared/verpackung/orders.ts';
import { ORDER_FIELDS } from '../../../shared/verpackung/orders.ts';
import { isPersonalColumn } from './drop.ts';

const ALIASES: Record<string, OrderField> = {
  name: 'external_number',
  order: 'external_number',
  ordernumber: 'external_number',
  bestellnummer: 'external_number',
  auftragsnummer: 'external_number',
  nummer: 'external_number',
  createdat: 'ordered_on',
  orderdate: 'ordered_on',
  date: 'ordered_on',
  datum: 'ordered_on',
  bestelldatum: 'ordered_on',
  bestelltag: 'ordered_on',
  shippedat: 'shipped_on',
  shipdate: 'shipped_on',
  versanddatum: 'shipped_on',
  versandtag: 'shipped_on',
  fulfilledat: 'shipped_on',
  financialstatus: 'financial_status',
  zahlungsstatus: 'financial_status',
  paymentstatus: 'financial_status',
  fulfillmentstatus: 'fulfillment_status',
  versandstatus: 'fulfillment_status',
  shippingcountry: 'destination_country',
  country: 'destination_country',
  land: 'destination_country',
  zielland: 'destination_country',
  lineitemsku: 'sku',
  sku: 'sku',
  artikel: 'sku',
  artikelnummer: 'sku',
  lineitemquantity: 'quantity',
  quantity: 'quantity',
  menge: 'quantity',
  anzahl: 'quantity',
  qty: 'quantity',
  lineitemrequiresshipping: 'requires_shipping',
  requiresshipping: 'requires_shipping',
  versandpflichtig: 'requires_shipping',
};

const norm = (header: string) => header.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');

export function isOrderField(value: string): value is OrderField {
  return (ORDER_FIELDS as readonly string[]).includes(value);
}

/** Requested mapping wins, then the remembered one, then a header-name alias. Column position is never used. */
export function resolveMapping(headers: string[], requested: Record<string, string> | undefined, remembered: Record<string, OrderField>): { mapping: Record<string, OrderField>; unmapped: string[]; dropped: string[] } {
  const mapping: Record<string, OrderField> = {};
  const unmapped: string[] = [];
  const dropped: string[] = [];
  const used = new Set<OrderField>();
  for (const header of headers) {
    const clean = header.replace(/^\uFEFF/, '').trim();
    if (!clean) continue;
    if (isPersonalColumn(clean)) {
      dropped.push(clean);
      continue;
    }
    const asked = requested?.[clean] ?? requested?.[header];
    const field = (asked && isOrderField(asked) ? asked : undefined) ?? remembered[clean] ?? ALIASES[norm(clean)];
    if (!field || used.has(field)) {
      unmapped.push(clean);
      continue;
    }
    used.add(field);
    mapping[clean] = field;
  }
  return { mapping, unmapped, dropped };
}

export interface CleanedRow {
  rowNumber: number;
  externalNumber: string | null;
  orderedOn: string | null;
  shippedOn: string | null;
  financialStatus: string | null;
  fulfillmentStatus: string | null;
  destinationCountry: string | null;
  sku: string | null;
  quantity: number | null;
  requiresShipping: boolean | null;
  error: RowError | null;
  yearUnclear: boolean;
}

export interface DraftOrder {
  externalNumber: string;
  orderedOn: string | null;
  shippedOn: string | null;
  financialStatus: string | null;
  fulfillmentStatus: string | null;
  destinationCountry: string | null;
  lines: { sku: string; quantity: number; requiresShipping: boolean; rowNumber: number }[];
  yearUnclear: boolean;
}

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const delimiter = detectDelimiter(src);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') {
      quoted = true;
      continue;
    }
    if (ch === delimiter) {
      row.push(cell);
      cell = '';
      continue;
    }
    if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      continue;
    }
    cell += ch;
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

function detectDelimiter(src: string): string {
  const line = src.split('\n')[0] ?? '';
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch in counts) counts[ch as ',' | ';' | '\t']++;
  }
  if (counts[';'] > counts[',']) return ';';
  if (counts['\t'] > counts[',']) return '\t';
  return ',';
}

export function tableFromText(text: string): { headers: string[]; rows: string[][] } {
  const table = parseCsv(text);
  const [header = [], ...rows] = table;
  return { headers: header.map((h) => h.replace(/^\uFEFF/, '').trim()), rows };
}

export async function tableFromBytes(bytes: Uint8Array, fileName: string): Promise<{ headers: string[]; rows: string[][] }> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.xlsx') || looksZip(bytes, 'xl/')) {
    const grid = await readXlsx(copyBuffer(bytes));
    return gridToTable(grid);
  }
  if (lower.endsWith('.ods') || looksZip(bytes, 'content.xml')) {
    return gridToTable(readOds(bytes));
  }
  return tableFromText(new TextDecoder().decode(bytes));
}

function gridToTable(grid: string[][]): { headers: string[]; rows: string[][] } {
  const [header = [], ...rows] = grid.filter((r) => r.some((c) => c.trim() !== ''));
  return { headers: header.map((h) => h.replace(/^\uFEFF/, '').trim()), rows };
}

function copyBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function looksZip(bytes: Uint8Array, name: string): boolean {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) return false;
  try {
    return unzip(bytes).has(name) || [...unzip(bytes).keys()].some((k) => k.endsWith(name));
  } catch {
    return false;
  }
}

/** Reads one table. Empty follow-up cells keep the order number, country and date. They never invent a quantity. */
export function readRows(headers: string[], rows: string[][], mapping: Record<string, OrderField>): CleanedRow[] {
  const index = new Map<OrderField, number>();
  headers.forEach((header, i) => {
    const field = mapping[header];
    if (field && !index.has(field)) index.set(field, i);
  });
  const out: CleanedRow[] = [];
  let carry: Carry | null = null;
  rows.forEach((cells, i) => {
    if (cells.every((c) => c.trim() === '')) return;
    const rowNumber = i + 2;
    const raw = readMapped(cells, index);
    const explicitNumber = raw.externalNumber?.trim() || null;
    const externalNumber = explicitNumber ?? carry?.externalNumber ?? null;
    if (!externalNumber) {
      out.push(blank(rowNumber, 'missing-number'));
      return;
    }
    const fresh = !carry || explicitNumber !== null && explicitNumber !== carry.externalNumber;
    if (fresh) {
      carry = { externalNumber, orderedOn: null, shippedOn: null, financialStatus: null, fulfillmentStatus: null, destinationCountry: null, requiresShipping: null, yearUnclear: false };
    }
    const current = carry!;
    const ordered = takeDate(raw.orderedOn, current.orderedOn);
    const shipped = takeDate(raw.shippedOn, current.shippedOn);
    const countryCell = raw.destinationCountry?.trim() || null;
    const country = countryCell ? countryCode(countryCell) : current.destinationCountry;
    let error: RowError | null = null;
    if (countryCell && current.destinationCountry && country !== current.destinationCountry && !fresh) error = 'country-conflict';
    const quantity = takeQuantity(raw.quantity);
    if (!error && quantity.error) error = quantity.error;
    if (!error && ordered.error) error = ordered.error;
    if (!error && shipped.error) error = shipped.error;
    if (!error && !ordered.date && !shipped.date && !ordered.yearUnclear && !shipped.yearUnclear) error = 'unreadable-date';
    const yearUnclear = ordered.yearUnclear || shipped.yearUnclear || current.yearUnclear;
    const sku = raw.sku?.trim() || null;
    if (!error && quantity.value !== null && !sku) error = 'missing-sku';
    const requires = takeBool(raw.requiresShipping) ?? current.requiresShipping;
    if (!error) {
      if (ordered.date) current.orderedOn = ordered.date;
      if (shipped.date) current.shippedOn = shipped.date;
      if (country && !error) current.destinationCountry = country;
      if (raw.financialStatus?.trim()) current.financialStatus = raw.financialStatus.trim();
      if (raw.fulfillmentStatus?.trim()) current.fulfillmentStatus = raw.fulfillmentStatus.trim();
      if (requires !== null) current.requiresShipping = requires;
      if (yearUnclear) current.yearUnclear = true;
    }
    out.push({
      rowNumber,
      externalNumber,
      orderedOn: error ? current.orderedOn : ordered.date ?? current.orderedOn,
      shippedOn: error ? current.shippedOn : shipped.date ?? current.shippedOn,
      financialStatus: raw.financialStatus?.trim() || current.financialStatus,
      fulfillmentStatus: raw.fulfillmentStatus?.trim() || current.fulfillmentStatus,
      destinationCountry: error === 'country-conflict' ? current.destinationCountry : country,
      sku,
      quantity: quantity.value,
      requiresShipping: requires,
      error,
      yearUnclear,
    });
  });
  return out;
}

interface Carry {
  externalNumber: string;
  orderedOn: string | null;
  shippedOn: string | null;
  financialStatus: string | null;
  fulfillmentStatus: string | null;
  destinationCountry: string | null;
  requiresShipping: boolean | null;
  yearUnclear: boolean;
}

function blank(rowNumber: number, error: RowError): CleanedRow {
  return {
    rowNumber, externalNumber: null, orderedOn: null, shippedOn: null, financialStatus: null, fulfillmentStatus: null,
    destinationCountry: null, sku: null, quantity: null, requiresShipping: null, error, yearUnclear: false,
  };
}

function readMapped(cells: string[], index: Map<OrderField, number>) {
  const cell = (field: OrderField) => {
    const at = index.get(field);
    return at === undefined ? null : cells[at] ?? null;
  };
  return {
    externalNumber: cell('external_number'),
    orderedOn: cell('ordered_on'),
    shippedOn: cell('shipped_on'),
    financialStatus: cell('financial_status'),
    fulfillmentStatus: cell('fulfillment_status'),
    destinationCountry: cell('destination_country'),
    sku: cell('sku'),
    quantity: cell('quantity'),
    requiresShipping: cell('requires_shipping'),
  };
}

function takeQuantity(raw: string | null): { value: number | null; error: RowError | null } {
  if (raw === null || raw.trim() === '') return { value: null, error: 'empty-quantity' };
  if (!/^[1-9]\d*$/.test(raw.trim())) return { value: null, error: 'bad-quantity' };
  return { value: Number(raw.trim()), error: null };
}

function takeBool(raw: string | null): boolean | null {
  if (raw === null || raw.trim() === '') return null;
  const v = raw.trim().toLowerCase();
  if (['true', 'ja', 'yes', '1', 'y'].includes(v)) return true;
  if (['false', 'nein', 'no', '0', 'n'].includes(v)) return false;
  return null;
}

function takeDate(raw: string | null, carried: string | null): { date: string | null; error: RowError | null; yearUnclear: boolean } {
  if (raw === null || raw.trim() === '') return { date: carried, error: null, yearUnclear: false };
  const text = raw.trim();
  const years = [...text.matchAll(/\b(?:19|20)\d{2}\b/g)].map((m) => m[0]);
  if (new Set(years).size > 1) return { date: null, error: null, yearUnclear: true };
  const date = calendarDate(text);
  if (!date) return { date: null, error: 'unreadable-date', yearUnclear: false };
  return { date, error: null, yearUnclear: false };
}

/** ISO, or a German day.month.year. A slash date is not read: the year would be a guess. */
export function calendarDate(text: string): string | null {
  const iso = text.match(/^(\d{4}-\d{2}-\d{2})(?:[ T]\d{2}:\d{2}(?::\d{2})?(?:\s*[+-]\d{2}:?\d{2}|Z)?)?$/);
  if (iso) return realDate(iso[1]!) ? iso[1]! : null;
  const de = text.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!de) return null;
  const date = `${de[3]}-${de[2]!.padStart(2, '0')}-${de[1]!.padStart(2, '0')}`;
  return realDate(date) ? date : null;
}

function realDate(date: string): boolean {
  if (!yearOf(date)) return false;
  const [y, m, d] = date.split('-').map(Number);
  const utc = new Date(Date.UTC(y!, m! - 1, d));
  return utc.getUTCFullYear() === y && utc.getUTCMonth() === m! - 1 && utc.getUTCDate() === d;
}

export function draftOrders(rows: CleanedRow[]): DraftOrder[] {
  const orders = new Map<string, DraftOrder>();
  for (const row of rows) {
    if (row.error || !row.externalNumber || row.quantity === null || !row.sku) continue;
    let order = orders.get(row.externalNumber);
    if (!order) {
      order = {
        externalNumber: row.externalNumber,
        orderedOn: row.orderedOn,
        shippedOn: row.shippedOn,
        financialStatus: row.financialStatus,
        fulfillmentStatus: row.fulfillmentStatus,
        destinationCountry: row.destinationCountry,
        lines: [],
        yearUnclear: false,
      };
      orders.set(row.externalNumber, order);
    }
    if (!order.orderedOn && row.orderedOn) order.orderedOn = row.orderedOn;
    if (!order.shippedOn && row.shippedOn) order.shippedOn = row.shippedOn;
    if (!order.destinationCountry && row.destinationCountry) order.destinationCountry = row.destinationCountry;
    if (!order.financialStatus && row.financialStatus) order.financialStatus = row.financialStatus;
    if (row.yearUnclear) order.yearUnclear = true;
    order.lines.push({ sku: row.sku, quantity: row.quantity, requiresShipping: row.requiresShipping ?? true, rowNumber: row.rowNumber });
  }
  for (const order of orders.values()) {
    if (order.yearUnclear || yearsOf(order).unclear) order.yearUnclear = true;
  }
  return [...orders.values()];
}

function yearsOf(order: DraftOrder): { unclear: boolean } {
  const left = yearOf(order.orderedOn);
  const right = yearOf(order.shippedOn);
  return { unclear: left !== null && right !== null && left !== right };
}

export function cleanedPayload(row: CleanedRow): Record<string, unknown> {
  return {
    externalNumber: row.externalNumber,
    orderedOn: row.orderedOn,
    shippedOn: row.shippedOn,
    financialStatus: row.financialStatus,
    fulfillmentStatus: row.fulfillmentStatus,
    destinationCountry: row.destinationCountry,
    sku: row.sku,
    quantity: row.quantity,
    requiresShipping: row.requiresShipping,
    yearUnclear: row.yearUnclear,
  };
}

function readOds(bytes: Uint8Array): string[][] {
  const xml = [...unzip(bytes).entries()].find(([name]) => name.endsWith('content.xml'))?.[1];
  if (!xml) throw new Error('ods');
  const rows: string[][] = [];
  for (const row of xml.matchAll(/<table:table-row\b([^>]*)>([\s\S]*?)<\/table:table-row>/g)) {
    const repeated = Number(row[1]!.match(/table:number-rows-repeated="(\d+)"/)?.[1] ?? 1);
    const cells: string[] = [];
    for (const cell of row[2]!.matchAll(/<table:table-cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-cell>)/g)) {
      const times = Number(cell[1]!.match(/table:number-columns-repeated="(\d+)"/)?.[1] ?? 1);
      const text = odsCell(cell[1]!, cell[2] ?? '');
      for (let n = 0; n < times; n++) cells.push(text);
    }
    const blank = cells.every((c) => c.trim() === '');
    if (blank && repeated > 1) continue;
    for (let n = 0; n < (blank ? 1 : repeated); n++) rows.push(cells);
  }
  return rows;
}

function odsCell(attrs: string, inner: string): string {
  const date = attrs.match(/office:date-value="([^"]+)"/)?.[1];
  if (date) return date.slice(0, 10);
  const texts = [...inner.matchAll(/<text:p\b[^>]*>([\s\S]*?)<\/text:p>/g)].map((m) => decodeXml(m[1]!.replace(/<[^>]+>/g, '')));
  if (texts.length) return texts.join(' ');
  return attrs.match(/office:value="([^"]+)"/)?.[1] ?? '';
}

function decodeXml(s: string): string {
  return s.replace(/&(amp|lt|gt|quot|apos);/g, (_, e: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[e] ?? e);
}

function unzip(b: Uint8Array): Map<string, string> {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('zip');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = new Map<string, string>();
  for (let k = 0; k < count; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('zip');
    const method = dv.getUint16(p + 10, true);
    const size = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true);
    const local = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
    const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const data = b.slice(start, start + size);
    if (method === 0) out.set(name, new TextDecoder().decode(data));
    else if (method === 8) out.set(name, inflateRawSync(data).toString('utf8'));
  }
  return out;
}
