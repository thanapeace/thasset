import { describe, expect, it } from "vitest";
import { recommendMix, type MixProduct } from "./mix";

const p = (id: number, rate: number, extra: Partial<MixProduct> = {}): MixProduct =>
  ({ id, productType: "savings", termMonths: null, rate, conditional: false, ...extra });

describe("recommendMix", () => {
  const accounts = [{ id: 1, balance: 300_000, rate: 0.0025, type: "savings", taxFree: false }];
  const dime = p(10, 0.03, { tiers: { mode: "progressive", tiers: [
    { min: 0, minInclusive: true, max: 10_000, maxInclusive: true, rate: 0.03 },
    { min: 10_000, minInclusive: false, max: 300_000, maxInclusive: true, rate: 0.01 },
    { min: 300_000, minInclusive: false, max: null, maxInclusive: false, rate: 0.002 },
  ] } });

  it("fills the best rates first, tiered products only where they pay best", () => {
    const r = recommendMix({ accounts, interestTax: 0.15, emergency: 0, products: [
      dime, p(11, 0.015, { maxDeposit: 100_000 }), p(12, 0.0125),
    ] });
    expect(r.pool).toBe(300_000);
    expect(r.picks).toEqual([
      { id: 12, amount: 190_000, netRate: 0.0125 },
      { id: 11, amount: 100_000, netRate: 0.015 },
      { id: 10, amount: 10_000, netRate: 0.03 },
    ]);
    expect(r.keep).toEqual([{ id: 1, amount: 0 }]);
  });

  it("no conditions unless asked; emergency stays liquid; fixed is taxed", () => {
    const products = [p(20, 0.05, { conditional: true }), p(21, 0.02, { productType: "fixed", termMonths: 12 }), p(22, 0.012)];
    const plain = recommendMix({ accounts, interestTax: 0.15, emergency: 100_000, products });
    expect(plain.picks.find((x) => x.id === 20)).toBeUndefined();
    // 2% fixed nets 1.7%: beats 1.2% savings for the non-emergency part only
    expect(plain.picks).toEqual([{ id: 21, amount: 200_000, netRate: 0.017 }, { id: 22, amount: 100_000, netRate: 0.012 }]);
    const all = recommendMix({ accounts, interestTax: 0.15, emergency: 100_000, products, includeConditional: true });
    expect(all.picks[0]).toMatchObject({ id: 20 });
  });

  it("skips accounts not worth opening and keeps money in a good held account", () => {
    const good = [{ id: 2, balance: 50_000, rate: 0.02, type: "savings", taxFree: false }];
    const r = recommendMix({ accounts: good, interestTax: 0.15, emergency: 0, products: [p(30, 0.0201)] });
    expect(r.picks).toEqual([]); // +0.01% on 50,000 = 5 baht a year
    expect(r.keep).toEqual([{ id: 2, amount: 50_000 }]);
  });
});

describe("recommendMix with few slots", () => {
  it("one big good account beats several tiny high-rate pockets", () => {
    const tiny = (id: number) => p(id, 0.03, { maxDeposit: 10_000 });
    const r = recommendMix({
      accounts: [{ id: 1, balance: 500_000, rate: 0.0025, type: "savings", taxFree: false }],
      interestTax: 0.15, emergency: 0, maxNew: 2,
      products: [tiny(1), tiny(2), tiny(3), tiny(4), p(9, 0.015)],
    });
    // 1.5% on 490,000 + 3% on 10,000, not four 10,000 pockets
    expect(r.picks).toEqual([{ id: 9, amount: 490_000, netRate: 0.015 }, { id: 1, amount: 10_000, netRate: 0.03 }]);
  });
});
