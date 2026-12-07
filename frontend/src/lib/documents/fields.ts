import type { DocumentDef, DocumentFields, FieldDef, Party } from "./types";

const emptyParty = (): Party => ({ name: null, title: null, company: null, noticeAddress: null });

const yearsKey = (field: FieldDef) => `${field.key}Years`;
const takesYears = (field: FieldDef) => field.options?.some((o) => o.takesYears) ?? false;

/**
 * A document's starting fields: registry defaults, everything else unknown.
 * Pass `today` (yyyy-mm-dd) in the browser to fill date fields marked defaultToday.
 */
export function initialFields(doc: DocumentDef, today?: string): DocumentFields {
  const values: DocumentFields["values"] = {};
  for (const field of doc.fields) {
    values[field.key] = field.default ?? (field.defaultToday && today ? today : null);
    if (takesYears(field)) values[yearsKey(field)] = field.defaultYears ?? null;
  }
  return { values, parties: Object.fromEntries(doc.roles.map((r) => [r.key, emptyParty()])) };
}

/** Fills date fields marked defaultToday that are still unknown. */
export function withToday(doc: DocumentDef, fields: DocumentFields, today: string): DocumentFields {
  const missing = doc.fields.filter((f) => f.defaultToday && fields.values[f.key] == null);
  if (missing.length === 0) return fields;
  return { ...fields, values: { ...fields.values, ...Object.fromEntries(missing.map((f) => [f.key, today])) } };
}

const sameOptions = (a: FieldDef, b: FieldDef) =>
  JSON.stringify(a.options?.map((o) => o.value) ?? []) === JSON.stringify(b.options?.map((o) => o.value) ?? []);

/**
 * Copies what the user already gave into another document: values of fields
 * with the same key and kind, and the details of parties with the same role.
 * Only unknown target values are filled, so nothing in the target is overwritten.
 * Returns the new fields and the labels of what was carried over.
 */
export function carryOver(
  from: DocumentDef,
  fromFields: DocumentFields,
  to: DocumentDef,
  toFields: DocumentFields,
): { fields: DocumentFields; carried: string[] } {
  const values = { ...toFields.values };
  const parties = { ...toFields.parties };
  const carried: string[] = [];

  for (const target of to.fields) {
    const source = from.fields.find((f) => f.key === target.key && f.kind === target.kind);
    if (!source || !sameOptions(source, target)) continue;
    const value = fromFields.values[source.key];
    if (value == null || value === "" || values[target.key] != null) continue;
    values[target.key] = value;
    if (takesYears(target)) values[yearsKey(target)] = fromFields.values[yearsKey(source)] ?? null;
    carried.push(target.label);
  }

  for (const role of to.roles) {
    const source = fromFields.parties[role.key];
    if (!source || !from.roles.some((r) => r.key === role.key)) continue;
    const target = parties[role.key] ?? emptyParty();
    const merged = { ...target };
    let changed = false;
    for (const key of Object.keys(merged) as (keyof Party)[]) {
      if (merged[key] == null && source[key]) {
        merged[key] = source[key];
        changed = true;
      }
    }
    if (changed) {
      parties[role.key] = merged;
      carried.push(`${role.label} details`);
    }
  }

  return { fields: { values, parties }, carried };
}

/** Labels of the key terms still unknown, in registry order. */
export function missingFields(doc: DocumentDef, fields: DocumentFields): string[] {
  return doc.fields
    .filter((f) => {
      const value = fields.values[f.key];
      return value == null || (typeof value === "string" && value.trim() === "");
    })
    .map((f) => f.label);
}
