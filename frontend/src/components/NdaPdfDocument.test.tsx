import fs from "node:fs";
import path from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import { buildCoverPage, defaultFormData } from "@/lib/nda/coverPage";
import { parseStandardTerms } from "@/lib/nda/parseStandardTerms";
import { NdaPdfDocument } from "./NdaPdfDocument";

const terms = parseStandardTerms(
  fs.readFileSync(path.join(__dirname, "../../../templates/Mutual-NDA.md"), "utf-8"),
);

function pageCount(pdf: Buffer): number {
  return (pdf.toString("latin1").match(/\/Type\s*\/Page\b/g) ?? []).length;
}

describe("NdaPdfDocument", () => {
  it("renders a complete NDA to a multi-page PDF", async () => {
    const data = {
      ...defaultFormData(),
      effectiveDate: "2026-12-07",
      governingLaw: "Delaware",
      jurisdiction: "New Castle, DE",
      party1: { name: "Jane Doe", title: "CEO", company: "Acme, Inc.", noticeAddress: "jane@acme.test" },
      party2: { name: "John Roe", title: "CTO", company: "Globex", noticeAddress: "1 Main St, Springfield" },
    };

    const pdf = await renderToBuffer(<NdaPdfDocument coverPage={buildCoverPage(data)} terms={terms} />);

    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    // Cover Page on its own page, then the Standard Terms.
    expect(pageCount(pdf)).toBeGreaterThanOrEqual(2);
  }, 30_000);

  it("renders when every optional and required field is blank", async () => {
    const pdf = await renderToBuffer(
      <NdaPdfDocument coverPage={buildCoverPage(defaultFormData())} terms={terms} />,
    );
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  }, 30_000);
});
