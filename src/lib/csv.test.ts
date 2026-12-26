import { describe, expect, it } from "vitest";

import { csvFileName, expensesCsv } from "./csv";
import type { Expense, Group } from "./groups";

const HEADER = "Date,Description,Category,Paid by,Amount,Currency,Split between,Note";

function expense(overrides: Partial<Expense> & Pick<Expense, "id">): Expense {
  return {
    description: overrides.id,
    amountMinor: 100,
    paidBy: "ada",
    splitBetween: ["ada", "bayo", "chi"],
    createdAt: "2026-12-20T00:00:00.000Z",
    ...overrides,
  };
}

function lagosTrip(expenses: Expense[], name = "Lagos trip"): Group {
  return {
    id: "g1",
    name,
    currency: "NGN",
    people: [
      { id: "ada", name: "Ada" },
      { id: "bayo", name: "Bayo" },
      { id: "chi", name: "Chi" },
    ],
    expenses,
  };
}

describe("expensesCsv", () => {
  it("[AC-3] starts with the header row and writes Dinner ₦9,000 by name, in major units", () => {
    const csv = expensesCsv(
      lagosTrip([
        expense({ id: "e1", description: "Dinner", amountMinor: 900000, date: "2026-12-20" }),
      ]),
    );

    expect(csv).toBe(`${HEADER}\r\n2026-12-20,Dinner,Other,Ada,9000.00,NGN,Ada; Bayo; Chi,`);
  });

  it("[AC-3] is only the header row for a group with no expenses", () => {
    expect(expensesCsv(lagosTrip([]))).toBe(HEADER);
  });

  it("[AC-3] lists the newest day first and, within a day, the one entered last first", () => {
    const csv = expensesCsv(
      lagosTrip([
        expense({ id: "Hotel", date: "2026-12-18", createdAt: "2026-12-20T00:00:00.000Z" }),
        expense({ id: "Taxi", date: "2026-12-22", createdAt: "2026-12-22T08:00:00.000Z" }),
        expense({ id: "Lunch", date: "2026-12-22", createdAt: "2026-12-22T13:00:00.000Z" }),
      ]),
    );

    const descriptions = csv
      .split("\r\n")
      .slice(1)
      .map((line) => line.split(",")[1]);
    expect(descriptions).toEqual(["Lunch", "Taxi", "Hotel"]);
  });

  it("[AC-3] quotes a description with a comma and a double quote, doubling the quote", () => {
    const csv = expensesCsv(
      lagosTrip([expense({ id: "e1", description: 'Suya, "extra" spicy', date: "2026-12-20" })]),
    );

    expect(csv.split("\r\n")[1]).toBe(
      '2026-12-20,"Suya, ""extra"" spicy",Other,Ada,1.00,NGN,Ada; Bayo; Chi,',
    );
  });

  it("[AC-3] quotes a note with a line break, keeping the break inside the field", () => {
    const csv = expensesCsv(
      lagosTrip([expense({ id: "Dinner", note: "Includes cake\nand drinks", date: "2026-12-20" })]),
    );

    expect(csv).toBe(
      `${HEADER}\r\n2026-12-20,Dinner,Other,Ada,1.00,NGN,Ada; Bayo; Chi,"Includes cake\nand drinks"`,
    );
  });

  it("[AC-3] writes amounts with the currency's two decimal places and no grouping", () => {
    const csv = expensesCsv(
      lagosTrip([
        expense({ id: "a", amountMinor: 123456789, date: "2026-12-23" }),
        expense({ id: "b", amountMinor: 1250, date: "2026-12-22" }),
        expense({ id: "c", amountMinor: 5, date: "2026-12-21" }),
      ]),
    );

    const amounts = csv
      .split("\r\n")
      .slice(1)
      .map((line) => line.split(",")[4]);
    expect(amounts).toEqual(["1234567.89", "12.50", "0.05"]);
  });

  it("writes the category chosen, and the day entered for an expense saved before dates", () => {
    const csv = expensesCsv(
      lagosTrip([
        expense({
          id: "Taxi",
          category: "Transport",
          paidBy: "bayo",
          splitBetween: ["ada", "bayo"],
          createdAt: "2026-12-19T22:00:00.000Z",
        }),
      ]),
    );

    expect(csv.split("\r\n")[1]).toBe("2026-12-19,Taxi,Transport,Bayo,1.00,NGN,Ada; Bayo,");
  });
});

describe("csvFileName", () => {
  it('[AC-3] names "Lagos trip!" lagos-trip-expenses.csv', () => {
    expect(csvFileName(lagosTrip([], "Lagos trip!"))).toBe("lagos-trip-expenses.csv");
  });

  it('[AC-3] names "!!!" expenses.csv', () => {
    expect(csvFileName(lagosTrip([], "!!!"))).toBe("expenses.csv");
  });

  it("collapses runs of anything but letters and digits into one dash", () => {
    expect(csvFileName(lagosTrip([], "  Abuja -- weekend 2027 "))).toBe(
      "abuja-weekend-2027-expenses.csv",
    );
  });
});
