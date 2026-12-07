import type { NdaFormData, PartyDetails } from "@/lib/nda/types";
import type { DocumentFields, Party } from "./types";

// The Mutual NDA keeps its own cover page, preview and PDF (lib/nda). They take
// NdaFormData, so the NDA's registry fields are converted here.

const text = (value: unknown) => (typeof value === "string" ? value : "");

function party(p: Party | undefined): PartyDetails {
  return {
    name: p?.name ?? "",
    title: p?.title ?? "",
    company: p?.company ?? "",
    noticeAddress: p?.noticeAddress ?? "",
  };
}

const years = (value: unknown) => (typeof value === "number" && value >= 1 ? value : 1);

export function toNdaFormData({ values, parties }: DocumentFields): NdaFormData {
  return {
    purpose: text(values.purpose),
    effectiveDate: text(values.effectiveDate),
    mndaTerm:
      values.mndaTerm === "untilTerminated"
        ? { type: "untilTerminated" }
        : { type: "expires", years: years(values.mndaTermYears) },
    confidentialityTerm:
      values.confidentialityTerm === "perpetuity"
        ? { type: "perpetuity" }
        : { type: "years", years: years(values.confidentialityTermYears) },
    governingLaw: text(values.governingLaw),
    jurisdiction: text(values.chosenCourts),
    modifications: text(values.modifications),
    party1: party(parties.party1),
    party2: party(parties.party2),
  };
}
