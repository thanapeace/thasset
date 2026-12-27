import { describe, expect, it } from "vitest";
import { createEdgar, EdgarError, isEdgarContact, latestFiling, type EdgarSubmissions } from "./edgar";

/** Answers with each status in turn (the last one repeats) and records the calls. */
function stub(...statuses: number[]) {
  const calls: { url: string; agent: string | null; at: number }[] = [];
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    const status = statuses[Math.min(calls.length, statuses.length - 1)]!;
    calls.push({ url: String(url), agent: new Headers(init?.headers).get("user-agent"), at: Date.now() });
    return new Response(status === 200 ? '{"ok":true}' : "blocked", { status });
  }) as typeof fetch;
  return { calls, fetchImpl };
}
const make = (s: ReturnType<typeof stub>, perSecond = 1000) => createEdgar({ contact: "Test test@example.com", fetchImpl: s.fetchImpl, perSecond, retryWaitMs: 1 });

describe("createEdgar", () => {
  it("sends the contact and builds the URLs", async () => {
    const s = stub(200);
    const e = make(s);
    await e.companyFacts(320193);
    await e.filingDocument(320193, "0000320193-25-000079", "aapl.htm");
    await e.frames("NetIncomeLoss", "USD", "CY2024");
    expect(s.calls.map((c) => c.url)).toEqual([
      "https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json",
      "https://www.sec.gov/Archives/edgar/data/320193/000032019325000079/aapl.htm",
      "https://data.sec.gov/api/xbrl/frames/us-gaap/NetIncomeLoss/USD/CY2024.json",
    ]);
    expect(s.calls.every((c) => c.agent === "Test test@example.com")).toBe(true);
  });

  it("returns null for 404 without retrying", async () => {
    const s = stub(404);
    expect(await make(s).submissions(1)).toBeNull();
    expect(s.calls).toHaveLength(1);
  });

  it("retries a rate limit, then succeeds", async () => {
    const s = stub(429, 503, 200);
    expect(await make(s).submissions(1)).toEqual({ ok: true });
    expect(s.calls).toHaveLength(3);
  });

  it("gives up after 3 tries with the status", async () => {
    const s = stub(403);
    const err = await make(s).submissions(1).catch((e) => e);
    expect(err).toBeInstanceOf(EdgarError);
    expect(err.status).toBe(403);
    expect(s.calls).toHaveLength(3);
  });

  it("spaces out requests started together", async () => {
    const s = stub(200);
    const e = make(s, 20); // 50 ms apart
    await Promise.all([e.submissions(1), e.submissions(2), e.submissions(3)]);
    expect(s.calls[2]!.at - s.calls[0]!.at).toBeGreaterThanOrEqual(95);
  });
});

describe("isEdgarContact", () => {
  it("accepts one plain line and rejects what can't go in a header", () => {
    expect(isEdgarContact("Jane Doe jane@example.com")).toBe(true);
    for (const bad of ["", " a", "a ", "a\nb", "a\r\nX: 1", "ชื่อ a@example.com", "x".repeat(201)]) expect(isEdgarContact(bad)).toBe(false);
    expect(isEdgarContact("x".repeat(200))).toBe(true);
  });
});

it("latestFiling finds the newest of a form", () => {
  const s = { filings: { recent: { form: ["8-K", "10-K", "10-K"], accessionNumber: ["a", "b", "c"], filingDate: ["3", "2", "1"], reportDate: ["", "", ""], primaryDocument: ["x", "y", "z"] } } } as unknown as EdgarSubmissions;
  expect(latestFiling(s, "10-K")).toEqual({ accession: "b", filed: "2", document: "y" });
  expect(latestFiling(s, "20-F")).toBeNull();
});
