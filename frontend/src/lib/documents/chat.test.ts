import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatError, sendChat, type ChatMessage } from "./chat";

const fields = { values: { governingLaw: null }, parties: {} };
const turn = { reply: "Hi", documentId: "pilot-agreement", fields, suggestedDocument: null };

describe("sendChat", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends the document, the conversation without app notices, and the fields", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(turn)));
    const messages: ChatMessage[] = [
      { role: "assistant", content: "Hello", suggestion: "pilot-agreement" },
      { role: "assistant", content: "Switched to the Pilot Agreement.", notice: true },
      { role: "user", content: "Acme" },
    ];

    expect(await sendChat("pilot-agreement", messages, fields)).toEqual(turn);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/chat");
    expect(JSON.parse(init.body)).toEqual({
      documentId: "pilot-agreement",
      messages: [
        { role: "assistant", content: "Hello" },
        { role: "user", content: "Acme" },
      ],
      fields,
    });
  });

  it("sends at most the last 100 messages", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(turn)));
    const messages = Array.from({ length: 150 }, (_, i): ChatMessage => ({ role: "user", content: `m${i}` }));
    await sendChat("mutual-nda", messages, fields);
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body).messages;
    expect(sent).toHaveLength(100);
    expect(sent[99].content).toBe("m149");
  });

  it.each([
    [() => Promise.reject(new TypeError("offline")), "Could not reach the server"],
    [() => Promise.resolve(new Response("{}", { status: 503 })), "not set up on this server"],
    [() => Promise.resolve(new Response("{}", { status: 429 })), "wait a while"],
    [() => Promise.resolve(new Response("{}", { status: 502 })), "could not respond"],
    [() => Promise.resolve(new Response("{}", { status: 422 })), "could not respond"],
  ])("turns failures into user-facing errors", async (respond, message) => {
    fetchMock.mockImplementation(respond);
    const error = await sendChat("mutual-nda", [{ role: "user", content: "Hi" }], fields).catch((e) => e);
    expect(error).toBeInstanceOf(ChatError);
    expect(error.message).toMatch(message);
  });
});
