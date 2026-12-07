import type { Inline } from "@/lib/nda/types";

// The document registry (backend/app/documents/registry.json), read at build time.

export interface OptionDef {
  value: string;
  label: string;
  /** The option needs a number of years, kept in the field's "<key>Years" value. */
  takesYears?: boolean;
}

export interface FieldDef {
  key: string;
  label: string;
  kind: "text" | "date" | "choice";
  description: string;
  options?: OptionDef[];
  default?: string;
  defaultYears?: number;
  /** Start with today's date (set in the browser, not at build time). */
  defaultToday?: boolean;
  variables?: string[];
}

export interface RoleDef {
  key: string;
  label: string;
  description: string;
}

export interface DocumentDef {
  id: string;
  name: string;
  shortName: string;
  description: string;
  template: string;
  /** "mutual-nda" keeps the NDA's own cover page; "key-terms" is the generic one. */
  layout: "mutual-nda" | "key-terms";
  roles: RoleDef[];
  fields: FieldDef[];
  partyVariables?: string[];
}

// A document's fields, exactly as /api/chat sends and receives them. null means
// "not known yet".

export interface Party {
  name: string | null;
  title: string | null;
  company: string | null;
  noticeAddress: string | null;
}

export type FieldValue = string | number | null;

export interface DocumentFields {
  values: Record<string, FieldValue>;
  parties: Record<string, Party>;
}

// Standard Terms in the nested format of the Common Paper templates other than the NDA.

export interface TermsItem {
  /** "1.", "1.2" or "(a)". */
  label: string;
  heading?: string;
  body: Inline[];
  children: TermsItem[];
}

export interface TermsDocument {
  title: string;
  items: TermsItem[];
}
