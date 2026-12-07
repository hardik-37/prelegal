"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { MAX_INPUT_LENGTH, type ChatMessage } from "@/lib/documents/chat";
import type { DocumentDef } from "@/lib/documents/types";

interface DocumentChatProps {
  messages: ChatMessage[];
  pending: boolean;
  error: string | null;
  /** Sends a message; resolves to false if it failed, so the text is given back to retry. */
  onSend: (text: string) => Promise<boolean>;
  documents: DocumentDef[];
  currentDocument: string;
  onSwitch: (id: string) => void;
}

const bubble = {
  user: "max-w-[85%] whitespace-pre-wrap rounded-lg rounded-br-sm bg-brand-purple px-3 py-2 text-sm text-white",
  assistant: "max-w-[85%] whitespace-pre-wrap rounded-lg rounded-bl-sm bg-stone-100 px-3 py-2 text-sm text-brand-navy",
};

/** The conversation with the AI assistant, which fills in the document as the user answers. */
export function DocumentChat({
  messages,
  pending,
  error,
  onSend,
  documents,
  currentDocument,
  onSwitch,
}: DocumentChatProps) {
  const [input, setInput] = useState("");
  const logRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, pending]);

  async function send() {
    const text = input.trim();
    if (!text || pending) return;
    setInput("");
    if (!(await onSend(text))) setInput(text);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send();
  }

  // Enter sends; Shift+Enter adds a new line.
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ol
        ref={logRef}
        role="log"
        aria-label="Conversation"
        className="max-h-[60vh] flex-1 space-y-3 overflow-y-auto px-6 py-4 lg:max-h-none"
      >
        {messages.map((message, i) => {
          if (message.notice) {
            return (
              <li key={i} className="text-center text-xs text-brand-gray">
                {message.content}
              </li>
            );
          }
          const suggested = documents.find((d) => d.id === message.suggestion);
          return (
            <li key={i} className={message.role === "user" ? "flex flex-col items-end" : "flex flex-col items-start"}>
              <p className={bubble[message.role]}>
                <span className="sr-only">{message.role === "user" ? "You: " : "Assistant: "}</span>
                {message.content}
              </p>
              {suggested && suggested.id !== currentDocument && (
                <button
                  type="button"
                  onClick={() => onSwitch(suggested.id)}
                  disabled={pending}
                  className="mt-1.5 rounded-md border border-brand-blue px-3 py-1 text-xs font-semibold text-brand-blue hover:bg-brand-blue/10 focus:outline-none focus:ring-2 focus:ring-brand-blue/30 disabled:opacity-50"
                >
                  Switch to {suggested.shortName}
                </button>
              )}
            </li>
          );
        })}
        {pending && (
          <li className="text-sm italic text-brand-gray" aria-live="polite">
            Assistant is typing…
          </li>
        )}
      </ol>

      <form onSubmit={onSubmit} className="space-y-2 border-t border-stone-200 px-6 py-4">
        {error && (
          <p role="alert" className="text-sm text-rose-600">
            {error}
          </p>
        )}
        <div className="flex items-end gap-2">
          <textarea
            aria-label="Message"
            rows={2}
            maxLength={MAX_INPUT_LENGTH}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Type your answer…"
            className="block min-h-11 flex-1 resize-none rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/30"
          />
          <button
            type="submit"
            disabled={pending || input.trim() === ""}
            className="rounded-md bg-brand-purple px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-brand-purple/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  );
}
