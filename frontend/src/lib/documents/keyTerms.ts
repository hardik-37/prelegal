import { formatDate } from "@/lib/nda/coverPage";
import type { DocumentDef, DocumentFields, FieldDef, Party } from "./types";

export interface KeyTermsRow {
  label: string;
  /** null while unknown. */
  value: string | null;
}

export interface SignatureRow {
  label: string;
  hint?: string;
  /** One value per role, in registry order. */
  values: string[];
}

/** The generic cover page used by every document except the Mutual NDA. */
export interface KeyTermsCover {
  title: string;
  intro: string;
  rows: KeyTermsRow[];
  signingStatement: string;
  roleLabels: string[];
  signatureRows: SignatureRow[];
  footer: string;
}

function displayValue(field: FieldDef, fields: DocumentFields): string | null {
  const value = fields.values[field.key];
  if (value == null) return null;
  const text = String(value).trim();
  if (text === "") return null;
  if (field.kind === "date") return formatDate(text) || null;
  if (field.kind === "choice") {
    const option = field.options?.find((o) => o.value === text);
    if (!option) return null;
    const years = fields.values[`${field.key}Years`];
    return option.takesYears && typeof years === "number"
      ? `${option.label}: ${years} year${years === 1 ? "" : "s"}`
      : option.label;
  }
  return text;
}

export function buildKeyTerms(doc: DocumentDef, fields: DocumentFields): KeyTermsCover {
  const partyRow = (label: string, key: keyof Party, hint?: string): SignatureRow => ({
    label,
    ...(hint && { hint }),
    values: doc.roles.map((r) => fields.parties[r.key]?.[key]?.trim() ?? ""),
  });

  return {
    title: doc.name,
    intro:
      `This ${doc.name} consists of these Key Terms and the Common Paper ${doc.name} ` +
      "Standard Terms that follow. Highlighted terms in the Standard Terms are defined in these Key Terms.",
    rows: doc.fields.map((f) => ({ label: f.label, value: displayValue(f, fields) })),
    signingStatement: `By signing below, each party agrees to this ${doc.name}.`,
    roleLabels: doc.roles.map((r) => r.label),
    // Signature and Date stay blank: they are completed when the parties sign.
    signatureRows: [
      { label: "Signature", values: doc.roles.map(() => "") },
      partyRow("Print Name", "name"),
      partyRow("Title", "title"),
      partyRow("Company", "company"),
      partyRow("Notice Address", "noticeAddress", "Email or postal address"),
      { label: "Date", values: doc.roles.map(() => "") },
    ],
    footer: `Based on the Common Paper ${doc.name} standard terms, free to use under CC BY 4.0.`,
  };
}

/** A safe download name such as "Cloud-Service-Agreement-Acme-and-Globex.pdf". */
export function documentFilename(doc: DocumentDef, fields: DocumentFields): string {
  const slug = (s: string) => s.trim().replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const companies = doc.roles.map((r) => slug(fields.parties[r.key]?.company ?? "")).filter(Boolean);
  return [slug(doc.shortName), companies.join("-and-")].filter(Boolean).join("-") + ".pdf";
}
