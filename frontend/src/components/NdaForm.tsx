"use client";

import type { ReactNode } from "react";
import type { NdaFormData, PartyDetails } from "@/lib/nda/types";

interface NdaFormProps {
  data: NdaFormData;
  onChange: (data: NdaFormData) => void;
}

const controlClass =
  "rounded-md border border-stone-300 bg-white text-sm text-stone-900 shadow-sm " +
  "placeholder:text-stone-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30";
const inputClass = `${controlClass} w-full px-3 py-2`;

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="block text-sm font-medium text-stone-800">{label}</span>
      {hint && <span className="block text-xs text-stone-500">{hint}</span>}
      {children}
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4 border-t border-stone-200 pt-5 first:border-t-0 first:pt-0">
      <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-indigo-700">
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

const YEAR_OPTIONS = Array.from({ length: 10 }, (_, i) => i + 1);

function YearsInput({
  value,
  disabled,
  onChange,
  label,
}: {
  value: number;
  disabled: boolean;
  onChange: (years: number) => void;
  label: string;
}) {
  return (
    <select
      aria-label={label}
      className={`${controlClass} w-16 shrink-0 px-2 py-1 disabled:bg-stone-100 disabled:text-stone-400`}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
    >
      {YEAR_OPTIONS.map((n) => (
        <option key={n} value={n}>
          {n}
        </option>
      ))}
    </select>
  );
}

function PartyFields({
  label,
  party,
  onChange,
}: {
  label: string;
  party: PartyDetails;
  onChange: (party: PartyDetails) => void;
}) {
  const set = (key: keyof PartyDetails) => (e: { target: { value: string } }) =>
    onChange({ ...party, [key]: e.target.value });

  return (
    <Section title={label}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company">
          <input className={inputClass} value={party.company} onChange={set("company")} placeholder="Acme, Inc." />
        </Field>
        <Field label="Print name">
          <input className={inputClass} value={party.name} onChange={set("name")} placeholder="Jane Doe" />
        </Field>
        <Field label="Title">
          <input className={inputClass} value={party.title} onChange={set("title")} placeholder="CEO" />
        </Field>
        <Field label="Notice address">
          <input
            className={inputClass}
            value={party.noticeAddress}
            onChange={set("noticeAddress")}
            placeholder="Email or postal address"
          />
        </Field>
      </div>
    </Section>
  );
}

/** The form for the key information that completes the Mutual NDA Cover Page. */
export function NdaForm({ data, onChange }: NdaFormProps) {
  const update = <K extends keyof NdaFormData>(key: K, value: NdaFormData[K]) =>
    onChange({ ...data, [key]: value });

  const { mndaTerm, confidentialityTerm } = data;

  return (
    <form className="space-y-6" onSubmit={(e) => e.preventDefault()}>
      <Section title="Agreement">
        <Field label="Purpose" hint="How Confidential Information may be used">
          <textarea
            className={`${inputClass} min-h-20`}
            value={data.purpose}
            onChange={(e) => update("purpose", e.target.value)}
          />
        </Field>

        <Field label="Effective date">
          <input
            type="date"
            className={inputClass}
            value={data.effectiveDate}
            onChange={(e) => update("effectiveDate", e.target.value)}
          />
        </Field>

        <div className="space-y-2" role="radiogroup" aria-label="MNDA term">
          <span className="block text-sm font-medium text-stone-800">MNDA term</span>
          <span className="block text-xs text-stone-500">The length of this MNDA</span>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="radio"
              name="mndaTerm"
              checked={mndaTerm.type === "expires"}
              onChange={() => update("mndaTerm", { type: "expires", years: 1 })}
            />
            Expires
            <YearsInput
              label="MNDA term in years"
              value={mndaTerm.type === "expires" ? mndaTerm.years : 1}
              disabled={mndaTerm.type !== "expires"}
              onChange={(years) => update("mndaTerm", { type: "expires", years })}
            />
            year(s) after the Effective Date
          </label>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="radio"
              name="mndaTerm"
              checked={mndaTerm.type === "untilTerminated"}
              onChange={() => update("mndaTerm", { type: "untilTerminated" })}
            />
            Continues until terminated
          </label>
        </div>

        <div className="space-y-2" role="radiogroup" aria-label="Term of confidentiality">
          <span className="block text-sm font-medium text-stone-800">Term of confidentiality</span>
          <span className="block text-xs text-stone-500">How long Confidential Information is protected</span>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="radio"
              name="confidentialityTerm"
              checked={confidentialityTerm.type === "years"}
              onChange={() => update("confidentialityTerm", { type: "years", years: 1 })}
            />
            <YearsInput
              label="Term of confidentiality in years"
              value={confidentialityTerm.type === "years" ? confidentialityTerm.years : 1}
              disabled={confidentialityTerm.type !== "years"}
              onChange={(years) => update("confidentialityTerm", { type: "years", years })}
            />
            year(s) after the Effective Date
          </label>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="radio"
              name="confidentialityTerm"
              checked={confidentialityTerm.type === "perpetuity"}
              onChange={() => update("confidentialityTerm", { type: "perpetuity" })}
            />
            In perpetuity
          </label>
        </div>
      </Section>

      <Section title="Governing law & jurisdiction">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Governing law" hint="State whose laws apply">
            <input
              className={inputClass}
              value={data.governingLaw}
              onChange={(e) => update("governingLaw", e.target.value)}
              placeholder="Delaware"
            />
          </Field>
          <Field label="Jurisdiction" hint="City or county and state of the courts">
            <input
              className={inputClass}
              value={data.jurisdiction}
              onChange={(e) => update("jurisdiction", e.target.value)}
              placeholder="New Castle, DE"
            />
          </Field>
        </div>
        <Field label="MNDA modifications" hint="Optional changes to the Standard Terms">
          <textarea
            className={`${inputClass} min-h-16`}
            value={data.modifications}
            onChange={(e) => update("modifications", e.target.value)}
            placeholder="None"
          />
        </Field>
      </Section>

      <PartyFields label="Party 1" party={data.party1} onChange={(p) => update("party1", p)} />
      <PartyFields label="Party 2" party={data.party2} onChange={(p) => update("party2", p)} />
    </form>
  );
}
