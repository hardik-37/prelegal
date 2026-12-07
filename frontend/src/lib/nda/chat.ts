import type { NdaFormData, PartyDetails } from "./types";

/** The opening message, shown without calling the AI. */
export const GREETING =
  "Hi! I'll help you put together a Mutual NDA. To start, who are the two parties to this agreement?";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

// The /api/chat wire format (see backend/app/chat/schemas.py). null means "not known yet".

interface ApiParty {
  name: string | null;
  title: string | null;
  company: string | null;
  noticeAddress: string | null;
}

export interface ApiNdaFields {
  purpose: string | null;
  effectiveDate: string | null;
  mndaTermType: "expires" | "untilTerminated" | null;
  mndaTermYears: number | null;
  confidentialityTermType: "years" | "perpetuity" | null;
  confidentialityTermYears: number | null;
  governingLaw: string | null;
  jurisdiction: string | null;
  modifications: string | null;
  party1: ApiParty;
  party2: ApiParty;
}

export interface ChatTurn {
  reply: string;
  fields: ApiNdaFields;
}

const nullIfBlank = (value: string) => (value.trim() === "" ? null : value);

function toApiParty(party: PartyDetails): ApiParty {
  return {
    name: nullIfBlank(party.name),
    title: nullIfBlank(party.title),
    company: nullIfBlank(party.company),
    noticeAddress: nullIfBlank(party.noticeAddress),
  };
}

/** The form data as the API expects it: blanks become null ("not known yet"). */
export function toApiFields(data: NdaFormData): ApiNdaFields {
  return {
    purpose: nullIfBlank(data.purpose),
    effectiveDate: nullIfBlank(data.effectiveDate),
    mndaTermType: data.mndaTerm.type,
    mndaTermYears: data.mndaTerm.type === "expires" ? data.mndaTerm.years : null,
    confidentialityTermType: data.confidentialityTerm.type,
    confidentialityTermYears:
      data.confidentialityTerm.type === "years" ? data.confidentialityTerm.years : null,
    governingLaw: nullIfBlank(data.governingLaw),
    jurisdiction: nullIfBlank(data.jurisdiction),
    modifications: nullIfBlank(data.modifications),
    party1: toApiParty(data.party1),
    party2: toApiParty(data.party2),
  };
}

function applyApiParty(prev: PartyDetails, api: ApiParty): PartyDetails {
  return {
    name: api.name ?? prev.name,
    title: api.title ?? prev.title,
    company: api.company ?? prev.company,
    noticeAddress: api.noticeAddress ?? prev.noticeAddress,
  };
}

/**
 * Applies the API's fields to the form data. null keeps the previous value.
 * The backend has already validated dates and years, so they are taken as given.
 */
export function applyApiFields(prev: NdaFormData, api: ApiNdaFields): NdaFormData {
  const mndaTerm: NdaFormData["mndaTerm"] =
    api.mndaTermType === null
      ? prev.mndaTerm
      : api.mndaTermType === "expires"
        ? { type: "expires", years: api.mndaTermYears ?? 1 }
        : { type: "untilTerminated" };

  const confidentialityTerm: NdaFormData["confidentialityTerm"] =
    api.confidentialityTermType === null
      ? prev.confidentialityTerm
      : api.confidentialityTermType === "years"
        ? { type: "years", years: api.confidentialityTermYears ?? 1 }
        : { type: "perpetuity" };

  return {
    purpose: api.purpose ?? prev.purpose,
    effectiveDate: api.effectiveDate ?? prev.effectiveDate,
    mndaTerm,
    confidentialityTerm,
    governingLaw: api.governingLaw ?? prev.governingLaw,
    jurisdiction: api.jurisdiction ?? prev.jurisdiction,
    modifications: api.modifications ?? prev.modifications,
    party1: applyApiParty(prev.party1, api.party1),
    party2: applyApiParty(prev.party2, api.party2),
  };
}

/** The most messages the API accepts; older ones are dropped from the request. */
const MAX_MESSAGES = 100;

/** The longest message a user can type (the API allows more, for assistant replies). */
export const MAX_INPUT_LENGTH = 4000;

/** Error from the chat API, with a message that can be shown to the user. */
export class ChatError extends Error {}

/** Sends the conversation and current fields to the AI, and returns its turn. */
export async function sendChat(messages: ChatMessage[], data: NdaFormData): Promise<ChatTurn> {
  let response: Response;
  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: messages.slice(-MAX_MESSAGES), fields: toApiFields(data) }),
    });
  } catch {
    throw new ChatError("Could not reach the server. Check your connection and try again.");
  }
  if (response.status === 503) {
    throw new ChatError("The AI assistant is not set up on this server.");
  }
  if (!response.ok) {
    throw new ChatError("The assistant could not respond. Please try again.");
  }
  return (await response.json()) as ChatTurn;
}
