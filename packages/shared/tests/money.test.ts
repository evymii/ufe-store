import { describe, expect, it } from "vitest";
import { DEFAULT_CURRENCY, formatMoney } from "../src/money";

describe("formatMoney", () => {
  it("defaults to tögrög with the symbol after the amount", () => {
    expect(DEFAULT_CURRENCY).toBe("MNT");
    expect(formatMoney(16_000_000)).toBe("160,000₮");
  });

  it("shows MNT cents only when there are any", () => {
    expect(formatMoney(16_000_050, "MNT")).toBe("160,000.50₮");
    expect(formatMoney(0, "MNT")).toBe("0₮");
    expect(formatMoney(-500_000, "MNT")).toBe("-5,000₮");
  });

  it("keeps standard formatting for other currencies", () => {
    expect(formatMoney(5900, "USD")).toBe("$59.00");
  });
});
