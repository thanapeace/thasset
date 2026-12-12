import { describe, expect, it } from "vitest";
import { shortHoldingName } from "./names";

describe("shortHoldingName", () => {
  it("keeps only the class code in parentheses", () => {
    expect(shortHoldingName("SCBS&P500FUND(SCBS&P500E)")).toBe("SCBS&P500E");
    expect(shortHoldingName("SCBGOLDHFUND(SCBGOLDHE)")).toBe("SCBGOLDHE");
    expect(shortHoldingName("SCBWORLD(SCBWORLD(E))")).toBe("SCBWORLD(E)");
    expect(shortHoldingName("SCBTAX(SCBTAX(26D))")).toBe("SCBTAX(26D)");
  });
  it("leaves other names alone", () => {
    expect(shortHoldingName("PTT")).toBe("PTT");
    expect(shortHoldingName("Vanguard S&P 500 (VOO)")).toBe("Vanguard S&P 500 (VOO)");
    expect(shortHoldingName("SCBWORLD(E)X")).toBe("SCBWORLD(E)X");
    expect(shortHoldingName("A(B)(C)")).toBe("A(B)(C)");
  });
});
