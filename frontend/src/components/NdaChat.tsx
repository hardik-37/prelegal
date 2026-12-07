"use client";

import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type KeyboardEvent,
  type SetStateAction,
} from "react";
import {
  applyApiFields,
  ChatError,
  GREETING,
  MAX_INPUT_LENGTH,
  sendChat,
  type ChatMessage,
} from "@/lib/nda/chat";
import type { NdaFormData } from "@/lib/nda/types";

interface NdaChatProps {
  data: NdaFormData;
  onDataChange: Dispatch<SetStateAction<NdaFormData>>;
}

/** Chat with the AI assistant, which fills in the NDA fields as the user answers. */
export function NdaChat({ data, onDataChange }: NdaChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([{ role: "assistant", content: GREETING }]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, pending]);

  async function send() {
    const text = input.trim();
    if (!text || pending) return;

    const history: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(history);
    setInput("");
    setError(null);
    setPending(true);
    try {
      const turn = await sendChat(history, data);
      setMessages([...history, { role: "assistant", content: turn.reply }]);
      onDataChange((prev) => applyApiFields(prev, turn.fields));
    } catch (err) {
      // Take the failed message out of the conversation and give it back to the
      // user to retry, so it is not resent with every later message.
      setMessages(messages);
      setInput(text);
      const known = err instanceof ChatError;
      if (!known) console.error(err);
      setError(known ? err.message : "Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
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
        {messages.map((message, i) => (
          <li key={i} className={message.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <p
              className={
                message.role === "user"
                  ? "max-w-[85%] whitespace-pre-wrap rounded-lg rounded-br-sm bg-brand-purple px-3 py-2 text-sm text-white"
                  : "max-w-[85%] whitespace-pre-wrap rounded-lg rounded-bl-sm bg-stone-100 px-3 py-2 text-sm text-brand-navy"
              }
            >
              <span className="sr-only">{message.role === "user" ? "You: " : "Assistant: "}</span>
              {message.content}
            </p>
          </li>
        ))}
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
