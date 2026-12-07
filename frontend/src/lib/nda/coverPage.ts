import type { CoverPage, NdaFormData, PartyDetails } from "./types";

// Wording below follows templates/Mutual-NDA-coverpage.md (Common Paper MNDA v1.0).

const STANDARD_TERMS_URL = "https://commonpaper.com/standards/mutual-nda/1.0";

export const DEFAULT_PURPOSE =
  "Evaluating whether to enter into a business relationship with the other party.";

const emptyParty: PartyDetails = { name: "", title: "", company: "", noticeAddress: "" };

export function defaultFormData(): NdaFormData {
  return {
    purpose: DEFAULT_PURPOSE,
    effectiveDate: "",
    mndaTerm: { type: "expires", years: 1 },
    confidentialityTerm: { type: "years", years: 1 },
    governingLaw: "",
    jurisdiction: "",
    modifications: "",
    party1: { ...emptyParty },
    party2: { ...emptyParty },
  };
}

/** Today's date in the user's time zone as yyyy-mm-dd. */
export function todayIso(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Formats an ISO date (yyyy-mm-dd) as e.g. "December 7, 2026"; "" stays "". */
export function formatDate(iso: string): string {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const [, year, month, day] = match.map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

function years(count: number): string {
  return `${count} year${count === 1 ? "" : "s"}`;
}

function valueOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function mndaTermText(term: NdaFormData["mndaTerm"]): string {
  return term.type === "expires"
    ? `Expires ${years(term.years)} from Effective Date.`
    : "Continues until terminated in accordance with the terms of the MNDA.";
}

export function confidentialityTermText(term: NdaFormData["confidentialityTerm"]): string {
  return term.type === "years"
    ? `${years(term.years)} from Effective Date, but in the case of trade secrets until Confidential Information is no longer considered a trade secret under applicable laws.`
    : "In perpetuity.";
}

/** Fills the Cover Page template with the user's form data. */
export function buildCoverPage(data: NdaFormData): CoverPage {
  const party = (key: keyof PartyDetails) => ({
    party1: data.party1[key].trim(),
    party2: data.party2[key].trim(),
  });

  return {
    title: "Mutual Non-Disclosure Agreement",
    intro:
      "This Mutual Non-Disclosure Agreement (the “MNDA”) consists of: (1) this Cover Page (“Cover Page”) and (2) the Common Paper Mutual NDA Standard Terms Version 1.0 (“Standard Terms”) identical to those posted at " +
      `${STANDARD_TERMS_URL}. Any modifications of the Standard Terms should be made on the Cover Page, which will control over conflicts with the Standard Terms.`,
    fields: [
      {
        heading: "Purpose",
        hint: "How Confidential Information may be used",
        value: valueOrNull(data.purpose),
      },
      { heading: "Effective Date", value: valueOrNull(formatDate(data.effectiveDate)) },
      {
        heading: "MNDA Term",
        hint: "The length of this MNDA",
        value: mndaTermText(data.mndaTerm),
      },
      {
        heading: "Term of Confidentiality",
        hint: "How long Confidential Information is protected",
        value: confidentialityTermText(data.confidentialityTerm),
      },
      { heading: "Governing Law", value: valueOrNull(data.governingLaw) },
      { heading: "Jurisdiction", value: valueOrNull(data.jurisdiction) },
      { heading: "MNDA Modifications", value: valueOrNull(data.modifications) ?? "None." },
    ],
    signingStatement:
      "By signing this Cover Page, each party agrees to enter into this MNDA as of the Effective Date.",
    // Signature and Date stay blank: they are completed when the parties sign.
    signatureRows: [
      { label: "Signature", party1: "", party2: "" },
      { label: "Print Name", ...party("name") },
      { label: "Title", ...party("title") },
      { label: "Company", ...party("company") },
      { label: "Notice Address", hint: "Email or postal address", ...party("noticeAddress") },
      { label: "Date", party1: "", party2: "" },
    ],
    footer:
      "Common Paper Mutual Non-Disclosure Agreement (Version 1.0) free to use under CC BY 4.0.",
  };
}

/** A safe download name such as "Mutual-NDA-Acme-Inc-and-Globex.pdf". */
export function pdfFilename(data: NdaFormData): string {
  const slug = (s: string) =>
    s.trim().replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const companies = [data.party1.company, data.party2.company].map(slug).filter(Boolean);
  return companies.length > 0
    ? `Mutual-NDA-${companies.join("-and-")}.pdf`
    : "Mutual-NDA.pdf";
}
