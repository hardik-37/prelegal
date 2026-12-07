import { describe, expect, it } from "vitest";
import {
  buildCoverPage,
  confidentialityTermText,
  DEFAULT_PURPOSE,
  defaultFormData,
  formatDate,
  mndaTermText,
  pdfFilename,
  todayIso,
} from "./coverPage";
import type { NdaFormData } from "./types";

function filledForm(): NdaFormData {
  return {
    ...defaultFormData(),
    effectiveDate: "2026-12-07",
    mndaTerm: { type: "expires", years: 2 },
    confidentialityTerm: { type: "perpetuity" },
    governingLaw: "Delaware",
    jurisdiction: "New Castle, DE",
    party1: { name: "Jane Doe", title: "CEO", company: "Acme, Inc.", noticeAddress: "jane@acme.test" },
    party2: { name: "John Roe", title: "CTO", company: "Globex", noticeAddress: "1 Main St, Springfield" },
  };
}

const valueOf = (data: NdaFormData, heading: string) =>
  buildCoverPage(data).fields.find((f) => f.heading === heading)?.value;

describe("formatDate", () => {
  it("formats ISO dates without shifting the day across time zones", () => {
    expect(formatDate("2026-01-01")).toBe("January 1, 2026");
    expect(formatDate("2026-12-31")).toBe("December 31, 2026");
  });

  it("returns an empty string for missing or invalid dates", () => {
    expect(formatDate("")).toBe("");
    expect(formatDate("12/07/2026")).toBe("");
  });
});

describe("todayIso", () => {
  it("pads month and day", () => {
    expect(todayIso(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
});

describe("term wording", () => {
  it("uses singular and plural years", () => {
    expect(mndaTermText({ type: "expires", years: 1 })).toBe("Expires 1 year from Effective Date.");
    expect(mndaTermText({ type: "expires", years: 3 })).toBe("Expires 3 years from Effective Date.");
  });

  it("matches the template's alternative options", () => {
    expect(mndaTermText({ type: "untilTerminated" })).toBe(
      "Continues until terminated in accordance with the terms of the MNDA.",
    );
    expect(confidentialityTermText({ type: "perpetuity" })).toBe("In perpetuity.");
    expect(confidentialityTermText({ type: "years", years: 5 })).toMatch(
      /^5 years from Effective Date, but in the case of trade secrets/,
    );
  });
});

describe("buildCoverPage", () => {
  it("fills every cover page field from the form", () => {
    const data = filledForm();
    expect(valueOf(data, "Purpose")).toBe(DEFAULT_PURPOSE);
    expect(valueOf(data, "Effective Date")).toBe("December 7, 2026");
    expect(valueOf(data, "MNDA Term")).toBe("Expires 2 years from Effective Date.");
    expect(valueOf(data, "Term of Confidentiality")).toBe("In perpetuity.");
    expect(valueOf(data, "Governing Law")).toBe("Delaware");
    expect(valueOf(data, "Jurisdiction")).toBe("New Castle, DE");
    expect(valueOf(data, "MNDA Modifications")).toBe("None.");
  });

  it("marks blank required fields as null and trims whitespace", () => {
    const data = { ...filledForm(), governingLaw: "   ", jurisdiction: " Wilmington, DE ", effectiveDate: "" };
    expect(valueOf(data, "Governing Law")).toBeNull();
    expect(valueOf(data, "Effective Date")).toBeNull();
    expect(valueOf(data, "Jurisdiction")).toBe("Wilmington, DE");
  });

  it("puts each party's details in the signature table and leaves signature and date blank", () => {
    const rows = Object.fromEntries(buildCoverPage(filledForm()).signatureRows.map((r) => [r.label, r]));
    expect(rows["Print Name"]).toMatchObject({ party1: "Jane Doe", party2: "John Roe" });
    expect(rows["Company"]).toMatchObject({ party1: "Acme, Inc.", party2: "Globex" });
    expect(rows["Notice Address"]).toMatchObject({ party1: "jane@acme.test", party2: "1 Main St, Springfield" });
    expect(rows["Signature"]).toMatchObject({ party1: "", party2: "" });
    expect(rows["Date"]).toMatchObject({ party1: "", party2: "" });
  });
});

describe("pdfFilename", () => {
  it("names the file after both companies", () => {
    expect(pdfFilename(filledForm())).toBe("Mutual-NDA-Acme-Inc-and-Globex.pdf");
  });

  it("falls back to a generic name", () => {
    expect(pdfFilename(defaultFormData())).toBe("Mutual-NDA.pdf");
  });
});
