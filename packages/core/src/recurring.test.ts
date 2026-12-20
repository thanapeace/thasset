import { describe, expect, it } from "vitest";
import { monthlyDueDates, nextMonthlyDue } from "./recurring";

describe("monthlyDueDates", () => {
  it("lists each month's date from the start up to today", () => {
    expect(monthlyDueDates({ day: 25, startDate: "2026-10-01", endDate: null }, null, "2026-12-20")).toEqual(["2026-10-25", "2026-11-25"]);
  });
  it("skips a day before the start date in the first month", () => {
    expect(monthlyDueDates({ day: 5, startDate: "2026-10-10", endDate: null }, null, "2026-12-20")).toEqual(["2026-11-05", "2026-12-05"]);
  });
  it("includes the start date itself and today", () => {
    expect(monthlyDueDates({ day: 20, startDate: "2026-12-20", endDate: null }, null, "2026-12-20")).toEqual(["2026-12-20"]);
  });
  it("only returns dates after the last posted one", () => {
    expect(monthlyDueDates({ day: 25, startDate: "2026-10-01", endDate: null }, "2026-10-25", "2026-12-26")).toEqual(["2026-11-25", "2026-12-25"]);
  });
  it("stops at the end date", () => {
    expect(monthlyDueDates({ day: 1, startDate: "2026-01-01", endDate: "2026-03-15" }, null, "2026-12-20")).toEqual(["2026-01-01", "2026-02-01", "2026-03-01"]);
  });
  it("falls on the last day of shorter months", () => {
    expect(monthlyDueDates({ day: 31, startDate: "2026-01-01", endDate: null }, null, "2026-04-30")).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  });
  it("crosses the year end", () => {
    expect(monthlyDueDates({ day: 15, startDate: "2026-12-01", endDate: null }, null, "2027-01-20")).toEqual(["2026-12-15", "2027-01-15"]);
  });
});

describe("nextMonthlyDue", () => {
  it("is this month's day when it is still ahead", () => {
    expect(nextMonthlyDue({ day: 25, startDate: "2026-01-01", endDate: null }, "2026-12-20")).toBe("2026-12-25");
  });
  it("rolls to next month once this month's day has passed", () => {
    expect(nextMonthlyDue({ day: 5, startDate: "2026-01-01", endDate: null }, "2026-12-20")).toBe("2027-01-05");
  });
  it("is null after the end date", () => {
    expect(nextMonthlyDue({ day: 5, startDate: "2026-01-01", endDate: "2026-12-31" }, "2026-12-20")).toBeNull();
  });
});
