import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import { initialFields } from "@/lib/documents/fields";
import { buildKeyTerms } from "@/lib/documents/keyTerms";
import { loadDocuments } from "@/lib/documents/loadDocuments";
import { KeyTermsPdfDocument } from "./KeyTermsPdfDocument";

const { documents, terms } = loadDocuments();

describe("KeyTermsPdfDocument", () => {
  it.each(documents.filter((d) => d.layout === "key-terms").map((d) => [d.id, d] as const))(
    "renders the %s to a multi-page PDF",
    async (_, doc) => {
      const fields = initialFields(doc, "2026-12-07");
      fields.parties[doc.roles[0].key] = { name: "Jane Doe", title: "CEO", company: "Acme", noticeAddress: "jane@acme.test" };

      const pdf = await renderToBuffer(<KeyTermsPdfDocument cover={buildKeyTerms(doc, fields)} terms={terms[doc.id]} />);

      expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
      expect((pdf.toString("latin1").match(/\/Type\s*\/Page\b/g) ?? []).length).toBeGreaterThanOrEqual(2);
    },
    30_000,
  );
});
