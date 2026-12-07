import { afterEach, describe, expect, it, vi } from "vitest";
import { applyApiFields, ChatError, sendChat, toApiFields, type ApiNdaFields } from "./chat";
import { defaultFormData } from "./coverPage";
import type { NdaFormData } from "./types";

function filled(): NdaFormData {
  return {
    ...defaultFormData(),
    effectiveDate: "2026-12-07",
    mndaTerm: { type: "expires", years: 3 },
    confidentialityTerm: { type: "perpetuity" },
    governingLaw: "Delaware",
    jurisdiction: "New Castle, DE",
    party1: { name: "Jane Doe", title: "CEO", company: "Acme, Inc.", noticeAddress: "jane@acme.com" },
    party2: { name: "", title: "", company: "Globex", noticeAddress: "" },
  };
}

const unknownParty = { name: null, title: null, company: null, noticeAddress: null };

function allUnknown(): ApiNdaFields {
  return {
    purpose: null,
    effectiveDate: null,
    mndaTermType: null,
    mndaTermYears: null,
    confidentialityTermType: null,
    confidentialityTermYears: null,
    governingLaw: null,
    jurisdiction: null,
    modifications: null,
    party1: { ...unknownParty },
    party2: { ...unknownParty },
  };
}

describe("toApiFields", () => {
  it("flattens the terms and sends blanks as null", () => {
    const api = toApiFields(filled());

    expect(api.mndaTermType).toBe("expires");
    expect(api.mndaTermYears).toBe(3);
    expect(api.confidentialityTermType).toBe("perpetuity");
    expect(api.confidentialityTermYears).toBeNull();
    expect(api.modifications).toBeNull();
    expect(api.party2).toEqual({ name: null, title: null, company: "Globex", noticeAddress: null });
  });
});

describe("applyApiFields", () => {
  it("round-trips the form data", () => {
    const data = filled();
    expect(applyApiFields(data, toApiFields(data))).toEqual(data);
    const defaults = { ...defaultFormData(), effectiveDate: "2026-12-07" };
    expect(applyApiFields(defaults, toApiFields(defaults))).toEqual(defaults);
  });

  it("keeps the previous value wherever the API says null", () => {
    const data = filled();
    expect(applyApiFields(data, allUnknown())).toEqual(data);
  });

  it("overwrites values, including clearing them with an empty string", () => {
    const api = {
      ...allUnknown(),
      governingLaw: "California",
      jurisdiction: "",
      party2: { ...unknownParty, name: "John Smith" },
    };

    const result = applyApiFields(filled(), api);

    expect(result.governingLaw).toBe("California");
    expect(result.jurisdiction).toBe("");
    expect(result.party2.name).toBe("John Smith");
    expect(result.party2.company).toBe("Globex");
  });

  it("maps each term option onto the form's term types", () => {
    const data = filled();
    const terms = (api: Partial<ApiNdaFields>) => {
      const result = applyApiFields(data, { ...allUnknown(), ...api });
      return [result.mndaTerm, result.confidentialityTerm];
    };

    expect(terms({ mndaTermType: "untilTerminated", confidentialityTermType: "years", confidentialityTermYears: 5 })).toEqual([
      { type: "untilTerminated" },
      { type: "years", years: 5 },
    ]);
    expect(terms({ mndaTermType: "expires", mndaTermYears: 2, confidentialityTermType: "perpetuity" })).toEqual([
      { type: "expires", years: 2 },
      { type: "perpetuity" },
    ]);
  });
});

describe("sendChat", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts the conversation and current fields", async () => {
    const turn = { reply: "Thanks!", fields: allUnknown() };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(turn), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const messages = [{ role: "user" as const, content: "Hi" }];

    await expect(sendChat(messages, filled())).resolves.toEqual(turn);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/chat");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ messages, fields: toApiFields(filled()) });
  });

  it("sends at most the latest 100 messages", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const messages = Array.from({ length: 120 }, (_, i) => ({ role: "user" as const, content: `m${i}` }));

    await sendChat(messages, filled());

    const sent = JSON.parse(fetchMock.mock.calls[0][1].body).messages;
    expect(sent).toHaveLength(100);
    expect(sent.at(-1).content).toBe("m119");
  });

  it.each([
    [503, "not set up"],
    [502, "could not respond"],
    [422, "could not respond"],
  ])("turns HTTP %i into a friendly error", async (status, text) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status })));
    const error = await sendChat([{ role: "user", content: "Hi" }], filled()).catch((e) => e);
    expect(error).toBeInstanceOf(ChatError);
    expect(error.message).toContain(text);
  });

  it("reports network failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(sendChat([{ role: "user", content: "Hi" }], filled())).rejects.toThrow(/reach the server/);
  });
});
