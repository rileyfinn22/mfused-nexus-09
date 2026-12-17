import type jsPDF from "jspdf";
import type { UserOptions } from "jspdf-autotable";
import { DOC_COLORS } from "@/lib/pdfDocument";

const NUMERIC_CELL_PADDING = { top: 4, right: 3, bottom: 4, left: 3 };
const NUMERIC_HORIZONTAL_PADDING = 6;

/**
 * Size numeric columns from their rendered contents. The old fixed widths left
 * too little room after padding, so values such as 1,228,500 and $121,658.20
 * wrapped onto a second line. Description receives the remaining page width.
 */
export function invoiceTableColumnStyles(
  doc: jsPDF,
  tableInnerWidth: number,
  tableData: Array<Array<string | number>>,
): UserOptions["columnStyles"] {
  const measureColumn = (column: number, fontStyle: "normal" | "bold") => {
    doc.setFont("helvetica", fontStyle);
    doc.setFontSize(9);
    return tableData.reduce(
      (widest, row) => Math.max(widest, doc.getTextWidth(String(row[column] ?? ""))),
      0,
    );
  };

  const skuWidth = 40;
  const quantityWidth = Math.max(20, measureColumn(2, "normal") + NUMERIC_HORIZONTAL_PADDING);
  const unitPriceWidth = Math.max(26, measureColumn(3, "normal") + NUMERIC_HORIZONTAL_PADDING);
  const amountWidth = Math.max(30, measureColumn(4, "bold") + NUMERIC_HORIZONTAL_PADDING);
  const descriptionWidth = Math.max(
    24,
    tableInnerWidth - skuWidth - quantityWidth - unitPriceWidth - amountWidth,
  );

  return {
    0: { cellWidth: skuWidth, textColor: DOC_COLORS.ink, fontStyle: "bold" },
    1: { cellWidth: descriptionWidth },
    2: {
      cellWidth: quantityWidth,
      halign: "right",
      overflow: "visible",
      cellPadding: NUMERIC_CELL_PADDING,
    },
    3: {
      cellWidth: unitPriceWidth,
      halign: "right",
      overflow: "visible",
      cellPadding: NUMERIC_CELL_PADDING,
    },
    4: {
      cellWidth: amountWidth,
      halign: "right",
      overflow: "visible",
      cellPadding: NUMERIC_CELL_PADDING,
      fontStyle: "bold",
      textColor: DOC_COLORS.ink,
    },
  };
}
