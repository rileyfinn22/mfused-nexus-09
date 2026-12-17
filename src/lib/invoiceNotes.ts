import type jsPDF from "jspdf";
import { DOC, drawNotes, ensureRoom } from "@/lib/pdfDocument";

export interface InvoiceNoteSection {
  label: "ORDER MEMO" | "NOTES";
  text: string;
}

/** Keep the order memo visible without overwriting or hiding invoice-specific notes. */
export function invoiceNoteSections(
  invoiceNotes?: string | null,
  orderMemo?: string | null,
): InvoiceNoteSection[] {
  const sections: InvoiceNoteSection[] = [];
  if (orderMemo?.trim()) sections.push({ label: "ORDER MEMO", text: orderMemo });
  if (invoiceNotes?.trim()) sections.push({ label: "NOTES", text: invoiceNotes });
  return sections;
}

/** Draw all customer-facing invoice notes, adding a page before a long block can clip. */
export function drawInvoiceNotes(
  doc: jsPDF,
  startY: number,
  invoiceNotes?: string | null,
  orderMemo?: string | null,
): number {
  let y = startY;
  const width = doc.internal.pageSize.getWidth() - DOC.MARGIN * 2;

  for (const section of invoiceNoteSections(invoiceNotes, orderMemo)) {
    const lineCount = doc.splitTextToSize(section.text, width).length;
    y = ensureRoom(doc, y, 14 + lineCount * 5);
    y = drawNotes(doc, y, section.label, section.text) + 8;
  }

  return y;
}
