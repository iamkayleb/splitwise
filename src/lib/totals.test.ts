import { describe, expect, it } from "vitest";

import type { Expense, Group } from "./groups";
import { expenseCount, groupTotalMinor, spendingByMonth } from "./totals";

function expense(id: string, amountMinor: number): Expense {
  return {
    id,
    description: id,
    amountMinor,
    paidBy: "ada",
    splitBetween: ["ada", "bayo"],
    createdAt: "2026-12-20T00:00:00.000Z",
  };
}

function groupWithExpenses(expenses: Expense[]): Group {
  return {
    id: "g1",
    name: "Lagos trip",
    currency: "NGN",
    people: [
      { id: "ada", name: "Ada" },
      { id: "bayo", name: "Bayo" },
    ],
    expenses,
  };
}

describe("groupTotalMinor", () => {
  it("[AC-3] returns 0 when a group has no expenses", () => {
    expect(groupTotalMinor(groupWithExpenses([]))).toBe(0);
  });

  it("[AC-3] sums expense amounts in whole minor units without floating point", () => {
    const cents = groupTotalMinor(groupWithExpenses([expense("e1", 10), expense("e2", 20)]));
    expect(cents).toBe(30);
    expect(Number.isSafeInteger(cents)).toBe(true);

    const total = groupTotalMinor(
      groupWithExpenses([expense("e1", 10), expense("e2", 20), expense("e3", 900000)]),
    );
    expect(total).toBe(900030);
    expect(Number.isSafeInteger(total)).toBe(true);
  });
});

describe("expenseCount", () => {
  it('[AC-3] formats singular "1 expense" and plural counts', () => {
    expect(expenseCount(0)).toBe("0 expenses");
    expect(expenseCount(1)).toBe("1 expense");
    expect(expenseCount(2)).toBe("2 expenses");
    expect(expenseCount(3)).toBe("3 expenses");
  });
});

describe("spendingByMonth", () => {
  function dated(id: string, amountMinor: number, date: string): Expense {
    return { ...expense(id, amountMinor), date };
  }

  it("[AC-3] is empty when a group has no expenses", () => {
    expect(spendingByMonth(groupWithExpenses([]))).toEqual([]);
  });

  it("[AC-3] totals and counts each month, newest first, across a year boundary", () => {
    const group = groupWithExpenses([
      dated("rent", 10000000, "2026-12-01"),
      dated("power", 1200000, "2027-01-03"),
      dated("water", 150000, "2026-12-31"),
      dated("gas", 300000, "2027-01-31"),
      dated("internet", 250000, "2026-11-15"),
    ]);

    expect(spendingByMonth(group)).toEqual([
      { month: "2027-01", totalMinor: 1500000, count: 2 },
      { month: "2026-12", totalMinor: 10150000, count: 2 },
      { month: "2026-11", totalMinor: 250000, count: 1 },
    ]);
  });

  it("[AC-3] dates an expense saved without a date by the day it was entered", () => {
    const group = groupWithExpenses([expense("old", 500), dated("new", 700, "2027-01-02")]);

    expect(spendingByMonth(group)).toEqual([
      { month: "2027-01", totalMinor: 700, count: 1 },
      { month: "2026-12", totalMinor: 500, count: 1 },
    ]);
  });

  it("[AC-3] ignores payments between people", () => {
    const group: Group = {
      ...groupWithExpenses([dated("rent", 10000000, "2026-12-01")]),
      settlements: [
        {
          id: "s1",
          from: "bayo",
          to: "ada",
          amountMinor: 5000000,
          date: "2026-12-05",
          createdAt: "2026-12-05T00:00:00.000Z",
        },
        {
          id: "s2",
          from: "bayo",
          to: "ada",
          amountMinor: 100,
          date: "2027-01-05",
          createdAt: "2027-01-05T00:00:00.000Z",
        },
      ],
    };

    expect(spendingByMonth(group)).toEqual([{ month: "2026-12", totalMinor: 10000000, count: 1 }]);
  });
});
