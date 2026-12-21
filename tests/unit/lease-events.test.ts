import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  endsLease,
  eventFieldProblem,
  eventProblem,
  isRequest,
  leaseEventListSchema,
  leaseEventSchema,
  parseAnswer,
  parseRecording,
} from "@/features/leases/schemas/lease-events.schema";

const store = {
  toString: () => "ESCALIA_SESSION=abc; XSRF-TOKEN=tok",
  get: (name: string) => (name === "XSRF-TOKEN" ? { value: "tok" } : undefined),
};
vi.mock("next/headers", () => ({ cookies: async () => store }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr-CA" }));

const LEASE = "0197a000-0000-7000-8000-000000000001";
const EVENT = "0197a000-0000-7000-8000-000000000002";
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};

const event = {
  id: EVENT,
  leaseId: LEASE,
  type: "ASSIGNMENT_REQUEST",
  state: "OPEN",
  receivedOn: "2027-03-03",
  responseDueOn: "2027-03-18",
  daysLeft: 15,
  proposedPerson: "Sam Roy",
};

describe("the lease events (FR-LEASE-06)", () => {
  it("reads the core's events, with or without a deadline", () => {
    const parsed = leaseEventListSchema.parse({
      events: [event, { ...event, id: "e2", type: "END_OF_LEASE", state: "DONE", responseDueOn: null }],
    });
    expect(parsed.events[0]?.daysLeft).toBe(15);
    expect(parsed.events[1]?.responseDueOn).toBeNull();
    expect(leaseEventListSchema.safeParse({ events: [{ ...event, state: "LATE" }] }).success).toBe(false);
  });

  it("knows which events wait for an answer and which end the lease", () => {
    expect(isRequest("ASSIGNMENT_REQUEST")).toBe(true);
    expect(isRequest("SUBLET_REQUEST")).toBe(true);
    expect(isRequest("TAL_DECISION")).toBe(false);
    expect(isRequest("RENEWAL")).toBe(false);
    expect(endsLease("END_OF_LEASE")).toBe(true);
    expect(endsLease("CO_TENANT_DEPARTURE")).toBe(false);
  });

  it("reads the recording form", () => {
    const base = { type: "ASSIGNMENT_REQUEST", receivedOn: "2027-03-03", proposedPerson: "Sam Roy, sam@example.test" };
    expect(parseRecording(form({ ...base, notes: " par courriel " }))).toEqual({
      ok: true,
      body: { ...base, notes: "par courriel" },
    });
    expect(parseRecording(form({ type: "END_OF_LEASE", receivedOn: "2027-03-03", effectiveOn: "2027-06-30" }))).toEqual(
      {
        ok: true,
        body: { type: "END_OF_LEASE", receivedOn: "2027-03-03", effectiveOn: "2027-06-30" },
      },
    );
    expect(parseRecording(form({ ...base, type: "RENEWAL" }))).toEqual({ ok: false, reason: "type" });
    expect(parseRecording(form({ ...base, receivedOn: "mars" }))).toEqual({ ok: false, reason: "received" });
    expect(parseRecording(form({ ...base, effectiveOn: "demain" }))).toEqual({ ok: false, reason: "effective" });
    expect(parseRecording(form({ type: "MUTUAL_TERMINATION", receivedOn: "2027-03-03" }))).toEqual({
      ok: false,
      reason: "effective",
    });
    expect(parseRecording(form({ ...base, proposedPerson: " " }))).toEqual({ ok: false, reason: "person" });
    expect(parseRecording(new FormData())).toEqual({ ok: false, reason: "type" });
  });

  it("FR-LEASE-06 AC-4, BR-4: an assignee's email makes the assignment take effect; without it only the request is kept", () => {
    const base = { type: "ASSIGNMENT_REQUEST", receivedOn: "2027-03-03", proposedPerson: "Sam Roy" };
    const assignor = "0197a000-0000-7000-8000-0000000000a1";
    expect(
      parseRecording(
        form({ ...base, assignorPersonId: assignor, assigneeEmail: " sam@example.test ", assigneeLanguage: "en" }),
      ),
    ).toEqual({
      ok: true,
      body: {
        ...base,
        assignment: {
          assignorPersonId: assignor,
          assigneeName: "Sam Roy",
          assigneeEmail: "sam@example.test",
          assigneeLanguage: "en",
        },
      },
    });
    expect(
      parseRecording(form({ ...base, assignorPersonId: assignor, assigneeEmail: "sam@example.test" })),
    ).toMatchObject({
      ok: true,
      body: { assignment: { assigneeLanguage: "fr" } },
    });
    expect(parseRecording(form({ ...base, assignorPersonId: assignor }))).toEqual({ ok: true, body: base });
    expect(parseRecording(form({ ...base, assigneeEmail: "sam@example.test" }))).toEqual({
      ok: false,
      reason: "assignor",
    });
    expect(parseRecording(form({ ...base, assignorPersonId: assignor, assigneeEmail: "sam" }))).toEqual({
      ok: false,
      reason: "assigneeEmail",
    });
    expect(
      parseRecording(form({ ...base, assignorPersonId: assignor, assigneeEmail: `${"a".repeat(250)}@x.test` })),
    ).toEqual({ ok: false, reason: "assigneeEmail" });
    expect(
      parseRecording(form({ ...base, type: "SUBLET_REQUEST", assignorPersonId: assignor, assigneeEmail: "s@x.test" })),
    ).toEqual({ ok: true, body: { ...base, type: "SUBLET_REQUEST" } });
  });

  it("FR-LEASE-06 AC-5: reads the late warning and the assignment of an event", () => {
    const event = leaseEventSchema.parse({
      id: "e",
      leaseId: "l",
      type: "NON_RENEWAL_BY_TENANT",
      state: "OPEN",
      receivedOn: "2027-04-30",
      warning: "OUTSIDE_NOTICE_WINDOW",
      assignment: { assignorPersonId: "a", assigneeName: "Sam", assigneeEmail: "s@x.test" },
    });
    expect(event.warning).toBe("OUTSIDE_NOTICE_WINDOW");
    expect(event.assignment?.assigneeLanguage).toBeUndefined();
  });

  it("reads the answer: a consent may carry expenses, a refusal needs a reason", () => {
    expect(parseAnswer(form({ answer: "consent", expenses: "50,00" }))).toEqual({
      ok: true,
      body: { consent: true, expensesCents: 5000 },
    });
    expect(parseAnswer(form({ answer: "consent", reason: "ok" }))).toEqual({
      ok: true,
      body: { consent: true, reason: "ok" },
    });
    expect(parseAnswer(form({ answer: "consent", expenses: "beaucoup" }))).toEqual({ ok: false, reason: "expenses" });
    expect(parseAnswer(form({ answer: "refuse", reason: "Revenus insuffisants", expenses: "10" }))).toEqual({
      ok: true,
      body: { consent: false, reason: "Revenus insuffisants" },
    });
    expect(parseAnswer(form({ answer: "refuse" }))).toEqual({ ok: false, reason: "reason" });
  });

  it("names the problem to show", () => {
    expect(eventProblem({ status: "done" })).toBeUndefined();
    expect(eventProblem({ status: "invalid", reason: "person" })).toBeUndefined();
    expect(eventProblem({ status: "invalid", reason: "id" })).toBe("id");
    expect(eventProblem({ status: "refused", message: "x" })).toBe("refused");
  });

  it("links validation problems to their lease-event controls", () => {
    expect(eventFieldProblem("received", "receivedOn")).toBe("received");
    expect(eventFieldProblem("effective", "effectiveOn")).toBe("effective");
    expect(eventFieldProblem("person", "proposedPerson")).toBe("person");
    expect(eventFieldProblem("expenses", "expenses")).toBe("expenses");
    expect(eventFieldProblem("reason", "reason")).toBe("reason");
    expect(eventFieldProblem("type", "type")).toBe("type");
    expect(eventFieldProblem("assignor", "assignorPersonId")).toBe("assignor");
    expect(eventFieldProblem("assigneeEmail", "assigneeEmail")).toBe("assigneeEmail");
    expect(eventProblem({ status: "invalid", reason: "assignor" })).toBeUndefined();
    expect(eventFieldProblem("id", "type")).toBeUndefined();
    expect(eventFieldProblem("received", "effectiveOn")).toBeUndefined();
  });
});

describe("fetchLeaseEvents and the actions", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("ESCALIA_BFF_URL", "http://bff.test");
    revalidatePath.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("reads the BFF page, or gives null so the rest of the lease still shows", async () => {
    const { fetchLeaseEvents } = await import("@/features/leases/server/lease-events.service");
    const fetcher = answer(200, { events: [event] });
    vi.stubGlobal("fetch", fetcher);
    expect((await fetchLeaseEvents(LEASE, "fr-CA"))?.events).toHaveLength(1);
    expect(String((fetcher.mock.calls[0] as unknown[])[0])).toContain(`/pages/leases/${LEASE}/events`);
    vi.stubGlobal("fetch", answer(404, { code: "lease.not_found" }));
    expect(await fetchLeaseEvents(LEASE, "fr-CA")).toBeNull();
  });

  it("records an event, answers a request and cancels one", async () => {
    const service = await import("@/features/leases/server/lease-events.service");
    const fetcher = answer(200, event);
    vi.stubGlobal("fetch", fetcher);
    const recording = form({ type: "ASSIGNMENT_REQUEST", receivedOn: "2027-03-03", proposedPerson: "Sam Roy" });
    expect(await service.recordLeaseEvent(LEASE, recording, "fr-CA")).toEqual({ status: "done" });
    expect(await service.answerLeaseEvent(LEASE, EVENT, form({ answer: "consent" }), "fr-CA")).toEqual({
      status: "done",
    });
    expect(await service.cancelLeaseEvent(LEASE, EVENT, " Saisi par erreur ", "fr-CA")).toEqual({ status: "done" });
    const urls = fetcher.mock.calls.map((call) => String((call as unknown[])[0]));
    expect(urls[0]).toContain(`/actions/record-lease-event/${LEASE}`);
    expect(urls[1]).toContain(`/actions/answer-lease-request/${LEASE}/${EVENT}`);
    expect(urls[2]).toContain(`/actions/cancel-lease-event/${LEASE}/${EVENT}`);
    expect(JSON.parse(String(((fetcher.mock.calls[2] as unknown[])[1] as RequestInit).body))).toEqual({
      reason: "Saisi par erreur",
    });
  });

  it("refuses what is not worth sending, and relays the core's refusal", async () => {
    const service = await import("@/features/leases/server/lease-events.service");
    const fetcher = answer(422, { code: "lease.event.serious_reason", detail: "Indiquez un motif sérieux." });
    vi.stubGlobal("fetch", fetcher);
    expect(await service.recordLeaseEvent("x", form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await service.recordLeaseEvent(LEASE, form({}), "fr-CA")).toEqual({ status: "invalid", reason: "type" });
    expect(await service.answerLeaseEvent(LEASE, "x", form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await service.answerLeaseEvent("x", EVENT, form({}), "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await service.answerLeaseEvent(LEASE, EVENT, form({ answer: "refuse" }), "fr-CA")).toEqual({
      status: "invalid",
      reason: "reason",
    });
    expect(await service.cancelLeaseEvent(LEASE, "x", "r", "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await service.cancelLeaseEvent("x", EVENT, "r", "fr-CA")).toEqual({ status: "invalid", reason: "id" });
    expect(await service.cancelLeaseEvent(LEASE, EVENT, "  ", "fr-CA")).toEqual({
      status: "invalid",
      reason: "reason",
    });
    expect(fetcher).not.toHaveBeenCalled();
    const refused = await service.answerLeaseEvent(LEASE, EVENT, form({ answer: "consent" }), "fr-CA");
    expect(refused).toEqual({ status: "refused", message: "Indiquez un motif sérieux." });
  });

  it("refreshes the lease page once an action is done, and not when it is refused", async () => {
    const actions = await import("@/features/leases/server/lease-events.actions");
    vi.stubGlobal("fetch", answer(200, event));
    const recording = form({ type: "TAL_DECISION", receivedOn: "2027-03-03" });
    expect(await actions.recordLeaseEventAction(LEASE, recording)).toEqual({ status: "done" });
    expect(await actions.answerLeaseEventAction(LEASE, EVENT, form({ answer: "consent" }))).toEqual({ status: "done" });
    expect(await actions.cancelLeaseEventAction(LEASE, EVENT, "erreur")).toEqual({ status: "done" });
    expect(revalidatePath).toHaveBeenCalledTimes(3);
    revalidatePath.mockClear();
    vi.stubGlobal("fetch", answer(422, { code: "lease.event.closed" }));
    expect((await actions.cancelLeaseEventAction(LEASE, EVENT, "erreur")).status).toBe("refused");
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
