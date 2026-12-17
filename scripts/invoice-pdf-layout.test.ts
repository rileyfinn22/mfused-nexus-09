import { describe, expect, it } from "vitest";
import jsPDF from "jspdf";
import { invoiceNoteSections } from "../src/lib/invoiceNotes";
import { invoiceTableColumnStyles } from "../src/lib/invoiceTableLayout";

describe("invoice PDF order memo", () => {
  it("includes the order memo even when the invoice has no notes", () => {
    expect(invoiceNoteSections(null, "Ship to the north dock")).toEqual([
      { label: "ORDER MEMO", text: "Ship to the north dock" },
    ]);
  });

  it("keeps invoice notes separately instead of replacing them with the order memo", () => {
    expect(invoiceNoteSections("Main blanket invoice", "Call before delivery")).toEqual([
      { label: "ORDER MEMO", text: "Call before delivery" },
      { label: "NOTES", text: "Main blanket invoice" },
    ]);
  });
});

describe("invoice PDF numeric columns", () => {
  it("fits 1,228,500 and $121,658.20 on one line each", () => {
    const doc = new jsPDF();
    const quantity = "1,228,500";
    const amount = "$121,658.20";
    const styles = invoiceTableColumnStyles(doc, 178, [
      ["H8700353SPHNC3", "3.5 inch PET tube", quantity, "$0.117", amount],
    ]) as Record<number, any>;

    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    expect(styles[2].cellWidth - 6).toBeGreaterThanOrEqual(doc.getTextWidth(quantity));
    expect(styles[2].overflow).toBe("visible");

    doc.setFont("helvetica", "bold");
    expect(styles[4].cellWidth - 6).toBeGreaterThanOrEqual(doc.getTextWidth(amount));
    expect(styles[4].overflow).toBe("visible");
  });
});
