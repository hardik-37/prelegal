import type { DocumentFields } from "./types";

/** The opening message, shown without calling the AI. */
export const GREETING =
  "Hi! I can help you draft a legal agreement. Pick a document type above, or tell me what you need. " +
  "We've started with a Mutual NDA: who are the two parties?";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  /** A note from the app itself (e.g. after switching document); never sent to the AI. */
  notice?: boolean;
  /** A document the assistant suggested switching to. */
  suggestion?: string;
}

/** One turn from /api/chat (see backend/app/chat/schemas.py). */
export interface ChatTurn {
  reply: string;
  documentId: string;
  fields: DocumentFields;
  suggestedDocument: string | null;
}

/** The most messages the API accepts; older ones are dropped from the request. */
const MAX_MESSAGES = 100;

/** The longest message a user can type (the API allows more, for assistant replies). */
export const MAX_INPUT_LENGTH = 4000;

/** Error from the chat API, with a message that can be shown to the user. */
export class ChatError extends Error {}

/** Sends the conversation and the document's current fields to the AI, and returns its turn. */
export async function sendChat(
  documentId: string,
  messages: ChatMessage[],
  fields: DocumentFields,
): Promise<ChatTurn> {
  const history = messages
    .filter((m) => !m.notice)
    .map(({ role, content }) => ({ role, content }))
    .slice(-MAX_MESSAGES);

  let response: Response;
  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId, messages: history, fields }),
    });
  } catch {
    throw new ChatError("Could not reach the server. Check your connection and try again.");
  }
  if (response.status === 503) {
    throw new ChatError("The AI assistant is not set up on this server.");
  }
  if (response.status === 429) {
    throw new ChatError("You've sent a lot of messages. Please wait a while and try again.");
  }
  if (!response.ok) {
    throw new ChatError("The assistant could not respond. Please try again.");
  }
  return (await response.json()) as ChatTurn;
}
