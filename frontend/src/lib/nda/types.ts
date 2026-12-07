/** A run of inline text inside a clause of the Standard Terms. */
export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; text: string }
  /** A reference to a term defined on the Cover Page, e.g. "Governing Law". */
  | { kind: "variable"; text: string }
  | { kind: "link"; text: string; href: string };

/** One numbered section of the Standard Terms, e.g. "9. Governing Law and Jurisdiction". */
export interface Clause {
  number: number;
  heading: string;
  body: Inline[];
}

/** The Mutual NDA Standard Terms, parsed from templates/Mutual-NDA.md. */
export interface StandardTerms {
  title: string;
  clauses: Clause[];
  /** The attribution and license line at the end of the template. */
  footer: Inline[];
}

export interface PartyDetails {
  name: string;
  title: string;
  company: string;
  /** An email or postal address for notices. */
  noticeAddress: string;
}

/** What the user enters in the form; everything else comes from the template. */
export interface NdaFormData {
  purpose: string;
  /** ISO date (yyyy-mm-dd), or "" when not chosen yet. */
  effectiveDate: string;
  mndaTerm: { type: "expires"; years: number } | { type: "untilTerminated" };
  confidentialityTerm: { type: "years"; years: number } | { type: "perpetuity" };
  governingLaw: string;
  jurisdiction: string;
  modifications: string;
  party1: PartyDetails;
  party2: PartyDetails;
}

/** A labelled field on the Cover Page; value is null when the user left it blank. */
export interface CoverPageField {
  heading: string;
  /** The template's explanatory label, e.g. "How Confidential Information may be used". */
  hint?: string;
  value: string | null;
}

export interface SignatureRow {
  label: string;
  hint?: string;
  party1: string;
  party2: string;
}

/** The completed Cover Page, ready to render as HTML or PDF. */
export interface CoverPage {
  title: string;
  intro: string;
  fields: CoverPageField[];
  signingStatement: string;
  signatureRows: SignatureRow[];
  footer: string;
}
