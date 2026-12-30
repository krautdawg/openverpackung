import PDFDocument from 'pdfkit';
import { materialLabel } from '../../shared/verpackung/reports.ts';

/**
 * System sheet. Copies `massText`. Does not round and does not read bookings.
 * The registration number is printed for a visual check. It is not an XML field.
 */

export interface SheetLine {
  materialCode: string;
  /** Stored text. The sheet prints this and does not derive it. */
  massText: string;
}

export interface SheetInput {
  periodFrom: string;
  periodTo: string;
  operatorId: string;
  registrationNumber: string | null;
  typeCode: string;
  lines: SheetLine[];
}

export interface SheetCell {
  periodFrom: string;
  periodTo: string;
  operatorId: string;
  registrationNumber: string;
  materialCode: string;
  massText: string;
}

/** The six columns. Mass is the stored text, unchanged. */
export function sheetCells(input: SheetInput): SheetCell[] {
  const registrationNumber = input.registrationNumber ?? '';
  return input.lines.map((line) => ({
    periodFrom: input.periodFrom,
    periodTo: input.periodTo,
    operatorId: input.operatorId,
    registrationNumber,
    materialCode: line.materialCode,
    massText: line.massText,
  }));
}

/** One A4 page. Uncompressed so the stored masses stay readable in the file bytes. */
export function renderSheet(input: SheetInput): Promise<Buffer> {
  const cells = sheetCells(input);
  const doc = new PDFDocument({
    size: 'A4',
    compress: false,
    margin: 56,
    info: {
      Title: `Systembogen ${input.periodFrom.slice(0, 4)}`,
      Subject: cells.map((c) => `${c.materialCode}=${c.massText}`).join(';'),
    },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));
  doc.font('Helvetica').fontSize(16).text(`Systembogen ${input.periodFrom.slice(0, 4)}.`);
  doc.moveDown(0.4);
  doc.fontSize(10).text('Eine Lesart der gespeicherten Summe, zum Beilegen, nicht zum Einreichen.');
  doc.moveDown(0.6);
  doc.text(`Zeitraum von ${input.periodFrom} bis ${input.periodTo}. ${input.typeCode}. Verpackungsart V.`);
  doc.text(`Systembetreiber-ID ${input.operatorId}`);
  doc.text(`Registrierungsnummer ${input.registrationNumber ?? 'nicht eingetragen'}`);
  doc.moveDown(0.6);
  doc.font('Helvetica-Bold').text('Zeitraum von    Zeitraum bis    Systembetreiber-ID    Registrierungsnummer    Materialcode    Masse');
  doc.moveDown(0.3);
  doc.font('Helvetica');
  for (const cell of cells) {
    const name = materialLabel(cell.materialCode, 'de');
    doc.text(`${cell.periodFrom}  ${cell.periodTo}  ${cell.operatorId}  ${cell.registrationNumber || '-'}  ${cell.materialCode}  ${name}  ${cell.massText}`);
  }
  doc.moveDown(1);
  doc.text('Dieselben Kilogramm wie in der LUCID-Datei. Keine zweite Rechnung.');
  doc.text('Keine Gebühr der Stelle. Keine Lizenz. Keine Registrierung. Keine Konformität.');
  doc.text('Die App lädt die Datei nicht hoch. Das tun Sie in der eigenen Sitzung.');
  doc.end();
  return done;
}
