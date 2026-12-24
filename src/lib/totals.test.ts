import { describe, expect, it } from "vitest";

import type { Expense, Group } from "./groups";
import { expenseCount, groupTotalMinor } from "./totals";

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
