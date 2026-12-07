import { describe, expect, it } from "vitest";
import { loadDocuments } from "./loadDocuments";
import { carryOver, initialFields, missingFields, withToday } from "./fields";

const { documents } = loadDocuments();
const byId = (id: string) => documents.find((d) => d.id === id)!;
const nda = byId("mutual-nda");
const csa = byId("cloud-service-agreement");
const sla = byId("service-level-agreement");
const pilot = byId("pilot-agreement");

describe("initialFields", () => {
  it("starts from registry defaults with every party unknown", () => {
    const fields = initialFields(nda);
    expect(fields.values).toMatchObject({
      purpose: expect.stringMatching(/^Evaluating whether/),
      effectiveDate: null,
      mndaTerm: "expires",
      mndaTermYears: 1,
      confidentialityTerm: "years",
      confidentialityTermYears: 1,
      governingLaw: null,
    });
    expect(Object.keys(fields.parties)).toEqual(["party1", "party2"]);
    expect(fields.parties.party1).toEqual({ name: null, title: null, company: null, noticeAddress: null });
  });

  it("fills today's date only in the browser, and never over a value", () => {
    expect(initialFields(csa, "2026-12-07").values.effectiveDate).toBe("2026-12-07");
    const fields = withToday(csa, initialFields(csa), "2026-12-07");
    expect(fields.values.effectiveDate).toBe("2026-12-07");
    expect(fields.values.orderDate).toBeNull();
    const dated = { ...fields, values: { ...fields.values, effectiveDate: "2027-01-01" } };
    expect(withToday(csa, dated, "2026-12-07")).toBe(dated);
  });
});

describe("carryOver", () => {
  it("copies shared fields and same-role parties into unknown values only", () => {
    const from = initialFields(csa);
    from.values.governingLaw = "Delaware";
    from.values.subscriptionPeriod = "12 months";
    from.values.chosenCourts = "";
    from.parties.customer = { name: "Jane", title: null, company: "Globex", noticeAddress: null };
    from.parties.provider = { name: null, title: null, company: "Acme", noticeAddress: null };
    const to = initialFields(sla);
    to.values.subscriptionPeriod = "24 months";

    const { fields, carried } = carryOver(csa, from, sla, to);

    expect(fields.values.subscriptionPeriod).toBe("24 months"); // already set: kept
    expect(fields.parties.customer).toEqual({ name: "Jane", title: null, company: "Globex", noticeAddress: null });
    expect(fields.parties.provider.company).toBe("Acme");
    expect(carried).toEqual(["Customer details", "Provider details"]);
  });

  it("carries law and courts, but not parties with different roles", () => {
    const from = initialFields(nda);
    from.values.governingLaw = "Delaware";
    from.values.chosenCourts = "New Castle, DE";
    from.parties.party1.company = "Acme";

    const { fields, carried } = carryOver(nda, from, pilot, initialFields(pilot));

    expect(fields.values.governingLaw).toBe("Delaware");
    expect(fields.values.chosenCourts).toBe("New Castle, DE");
    expect(fields.parties.customer.company).toBeNull();
    const label = (key: string) => pilot.fields.find((f) => f.key === key)!.label;
    expect(carried).toEqual([label("governingLaw"), label("chosenCourts")]);
  });
});

describe("missingFields", () => {
  it("lists unknown and blank key terms in order", () => {
    const fields = initialFields(sla);
    fields.values.targetUptime = "99.9%";
    fields.values.supportChannel = "  ";
    expect(missingFields(sla, fields)).toEqual(
      sla.fields.filter((f) => f.key !== "targetUptime").map((f) => f.label),
    );
  });
});
