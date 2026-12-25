import { describe, expect, it } from "vitest";

import { CATEGORIES, expenseCategory, isCategory } from "./categories";
import type { Expense } from "./groups";

const taxi: Expense = {
  id: "e1",
  description: "Taxi",
  amountMinor: 300000,
  paidBy: "p1",
  splitBetween: ["p1", "p2"],
  date: "2026-12-22",
  createdAt: "2026-12-22T09:00:00.000Z",
};

describe("CATEGORIES", () => {
  it("lists the six categories in the order the form offers them, Other last", () => {
    expect(CATEGORIES).toEqual([
      "Food and drink",
      "Transport",
      "Accommodation",
      "Groceries",
      "Activities",
      "Other",
    ]);
  });
});

describe("isCategory", () => {
  it.each(CATEGORIES)("accepts %j", (category) => {
    expect(isCategory(category)).toBe(true);
  });

  it.each(["", "transport", " Transport", "Food", "Fuel", 1, null, undefined])(
    "refuses %j",
    (value) => {
      expect(isCategory(value)).toBe(false);
    },
  );
});

describe("expenseCategory", () => {
  it("[AC-3] returns the category stored with the expense", () => {
    expect(expenseCategory({ ...taxi, category: "Transport" })).toBe("Transport");
  });

  it('[AC-3] returns "Other" for an expense saved before categories existed', () => {
    expect(expenseCategory(taxi)).toBe("Other");
  });
});
