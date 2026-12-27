import { describe, expect, it } from "vitest";

import { calendarDate, formatCalendarDate, formatMonth, isCalendarDate } from "./dates";

describe("isCalendarDate", () => {
  it.each(["2026-12-22", "2024-02-29", "2000-02-29", "2026-01-31", "2026-04-30"])(
    "accepts the real day %j",
    (value) => {
      expect(isCalendarDate(value)).toBe(true);
    },
  );

  it.each([
    "",
    "2026-02-29",
    "1900-02-29",
    "2026-04-31",
    "2026-13-01",
    "2026-00-10",
    "2026-12-00",
    "2026-12-2",
    "22/12/2026",
    "2026-12-22T00:00:00.000Z",
    " 2026-12-22",
  ])("refuses %j", (value) => {
    expect(isCalendarDate(value)).toBe(false);
  });

  it("refuses something that is not text", () => {
    expect(isCalendarDate(20261222)).toBe(false);
    expect(isCalendarDate(undefined)).toBe(false);
  });
});

describe("calendarDate", () => {
  it("gives the local day, zero-padded", () => {
    expect(calendarDate(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(calendarDate(new Date(2026, 11, 25, 0, 0))).toBe("2026-12-25");
  });
});

describe("formatCalendarDate", () => {
  it("writes the day, short month and year", () => {
    expect(formatCalendarDate("2026-12-22")).toBe("22 Dec 2026");
    expect(formatCalendarDate("2027-01-05")).toBe("5 Jan 2027");
  });

  it("gives back anything that is not a calendar date as it was", () => {
    expect(formatCalendarDate("soon")).toBe("soon");
  });
});

describe("formatMonth", () => {
  it("[AC-3] names January and December with the year", () => {
    expect(formatMonth("2027-01")).toBe("January 2027");
    expect(formatMonth("2026-12")).toBe("December 2026");
  });

  it.each(["", "2026-13", "2026-00", "2026-1", "2026-12-01", "December 2026"])(
    "gives back %j as it was",
    (value) => {
      expect(formatMonth(value)).toBe(value);
    },
  );
});
