import { describe, expect, it } from "vitest";
import { initialFields } from "./fields";
import { buildKeyTerms, documentFilename } from "./keyTerms";
import { loadDocuments } from "./loadDocuments";
import { toNdaFormData } from "./ndaAdapter";

const { documents } = loadDocuments();
const byId = (id: string) => documents.find((d) => d.id === id)!;

describe("buildKeyTerms", () => {
  it("shows each key term, formatted, and blanks for unknown ones", () => {
    const csa = byId("cloud-service-agreement");
    const fields = initialFields(csa);
    fields.values.effectiveDate = "2027-01-15";
    fields.values.governingLaw = " Delaware ";
    fields.parties.provider = { name: "Ann", title: "CEO", company: "Acme", noticeAddress: null };

    const cover = buildKeyTerms(csa, fields);

    const row = (label: string) => cover.rows.find((r) => r.label === label)?.value;
    expect(cover.title).toBe("Cloud Service Agreement");
    expect(cover.rows).toHaveLength(csa.fields.length);
    expect(row("Effective Date")).toBe("January 15, 2027");
    expect(row("Governing Law")).toBe("Delaware");
    expect(row("Subscription Period")).toBeNull();
    expect(cover.roleLabels).toEqual(["Customer", "Provider"]);
    const company = cover.signatureRows.find((r) => r.label === "Company")!;
    expect(company.values).toEqual(["", "Acme"]);
  });

  it("shows choice labels, with years only for options that take them", () => {
    // Only the NDA has choice fields today, but the generic cover handles any document.
    const nda = byId("mutual-nda");
    const fields = initialFields(nda);
    fields.values.mndaTermYears = 2;
    fields.values.confidentialityTerm = "perpetuity";
    const row = (key: string) =>
      buildKeyTerms(nda, fields).rows.find((r) => r.label === nda.fields.find((f) => f.key === key)!.label)!.value;
    expect(row("mndaTerm")).toBe("Expires after a number of years: 2 years");
    expect(row("confidentialityTerm")).toBe(nda.fields[3].options![1].label);
  });
});

describe("documentFilename", () => {
  it("names the file after the document and the companies", () => {
    const pilot = byId("pilot-agreement");
    const fields = initialFields(pilot);
    expect(documentFilename(pilot, fields)).toBe(`${pilot.shortName.replace(/\s+/g, "-")}.pdf`);
    fields.parties.customer.company = "Globex, Inc.";
    fields.parties.provider.company = "Acme";
    expect(documentFilename(pilot, fields)).toBe(`${pilot.shortName.replace(/\s+/g, "-")}-Globex-Inc-and-Acme.pdf`);
  });
});

describe("toNdaFormData", () => {
  it("maps the NDA registry fields to the cover page's form data", () => {
    const fields = initialFields(byId("mutual-nda"), "2026-12-07");
    fields.values.chosenCourts = "New Castle, DE";
    fields.values.confidentialityTerm = "perpetuity";
    fields.values.mndaTermYears = 3;
    fields.parties.party1.company = "Acme";

    const data = toNdaFormData(fields);

    expect(data).toMatchObject({
      effectiveDate: "2026-12-07",
      mndaTerm: { type: "expires", years: 3 },
      confidentialityTerm: { type: "perpetuity" },
      governingLaw: "",
      jurisdiction: "New Castle, DE",
      modifications: "",
    });
    expect(data.party1).toEqual({ name: "", title: "", company: "Acme", noticeAddress: "" });
  });
});
