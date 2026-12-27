import { describe, expect, it } from "vitest";
import { fetchHistory, parseHistory } from "./yahoo-history";

const at = (iso: string) => Date.parse(iso) / 1000;
const body = {
  chart: { result: [{
    meta: { currency: "USD", exchangeTimezoneName: "America/New_York" },
    // local midnight on the 1st: 05:00 UTC in winter, 04:00 in summer
    timestamp: [at("2020-01-01T05:00:00Z"), at("2020-08-01T04:00:00Z"), at("2020-09-01T04:00:00Z")],
    indicators: { quote: [{ open: [74, 108, null], close: [77, 129, null] }], adjclose: [{ adjclose: [75, 126, null] }] },
    events: { splits: { b: { date: at("2020-08-31T13:30:00Z"), numerator: 4, denominator: 1 }, a: { date: at("2014-06-09T13:30:00Z"), numerator: 1, denominator: 10 } } },
  }] },
};
const answer = (status: number, json: unknown) => {
  const calls: string[] = [];
  const fetchImpl = (async (u: string | URL | Request) => { calls.push(String(u)); return new Response(JSON.stringify(json), { status }); }) as typeof fetch;
  return { calls, opts: { fetchImpl, retryWaitMs: 1 } };
};

describe("parseHistory", () => {
  it("dates bars on the exchange's calendar, skips empty ones and sorts splits", () => {
    const h = parseHistory(body)!;
    expect(h.bars).toEqual([
      { date: "2020-01-01", open: 74, close: 77, adjClose: 75 },
      { date: "2020-08-01", open: 108, close: 129, adjClose: 126 },
    ]);
    expect(h.splits).toEqual([{ date: "2014-06-09", ratio: 0.1 }, { date: "2020-08-31", ratio: 4 }]);
  });
});

describe("fetchHistory", () => {
  it("includes the last day", async () => {
    const a = answer(200, body);
    await fetchHistory("AAPL", "2020-01-01", "2020-09-01", "1mo", a.opts);
    expect(new URL(a.calls[0]!).searchParams.get("period2")).toBe(String(at("2020-09-02T00:00:00Z")));
  });

  it("tells 'no data' from 'request failed'", async () => {
    expect(await fetchHistory("X", "2020-01-01", "2020-02-01", "1d", answer(404, {}).opts)).toBeNull();
    const early = { chart: { result: null, error: { description: "Data doesn't exist for startDate = 1, endDate = 2" } } };
    expect(await fetchHistory("X", "2020-01-01", "2020-02-01", "1d", answer(400, early).opts)).toBeNull();
    const limited = answer(429, {});
    await expect(fetchHistory("X", "2020-01-01", "2020-02-01", "1d", limited.opts)).rejects.toThrow(/HTTP 429/);
    expect(limited.calls).toHaveLength(3);
  });
});
