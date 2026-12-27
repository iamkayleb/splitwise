import { describe, expect, it } from "vitest";

import { computeBalances } from "./balances";
import { CATEGORIES } from "./categories";
import {
  createExpense,
  draftFromExpense,
  expenseDate,
  filterExpenses,
  removeExpense,
  restoreExpense,
  sortExpenses,
  updateExpense,
  type ExpenseDraft,
} from "./expenses";
import type { Expense, Group, Person } from "./groups";
import { amountProblem } from "./money";

const people: Person[] = [
  { id: "p1", name: "Ada" },
  { id: "p2", name: "Bayo" },
  { id: "p3", name: "Chi" },
];

const lagos = { people, currency: "NGN" as const };

const draft = (over: Partial<ExpenseDraft> = {}): ExpenseDraft => ({
  description: "Dinner",
  amount: "9000",
  date: "2026-12-22",
  category: "Other",
  note: "",
  paidBy: "p1",
  splitBetween: ["p1", "p2", "p3"],
  splitMode: "equal",
  exactAmounts: {},
  weights: {},
  ...over,
});

describe("createExpense", () => {
  it("builds an expense with trimmed description, minor-unit amount, and normalized split order", () => {
    const result = createExpense(
      draft({ description: "  Dinner  ", splitBetween: ["p3", "p1"] }),
      lagos,
      () => "e1",
      () => "2026-12-20T00:00:00.000Z",
    );

    expect(result).toEqual({
      ok: true,
      expense: {
        id: "e1",
        description: "Dinner",
        amountMinor: 900000,
        paidBy: "p1",
        splitBetween: ["p1", "p3"],
        date: "2026-12-22",
        category: "Other",
        createdAt: "2026-12-20T00:00:00.000Z",
      },
    });
  });

  it("refuses a blank description", () => {
    const result = createExpense(draft({ description: "   " }), lagos, () => "e1");
    expect(result).toEqual({
      ok: false,
      errors: { description: "Say what the expense was for." },
    });
  });

  it.each(["", "0", "-3", "abc", "1.234", "1000000001"])("refuses invalid amount %j", (amount) => {
    const result = createExpense(draft({ amount }), lagos, () => "e1");
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors.amount).toBe(amountProblem(amount));
    expect(amountProblem(amount)).not.toBeNull();
  });

  it("refuses when nobody is selected under For whom", () => {
    const result = createExpense(draft({ splitBetween: [] }), lagos, () => "e1");
    expect(result).toEqual({
      ok: false,
      errors: { splitBetween: "Select at least one person under For whom." },
    });
  });

  it("refuses an unknown payer", () => {
    const result = createExpense(draft({ paidBy: "unknown" }), lagos, () => "e1");
    expect(result).toEqual({
      ok: false,
      errors: { paidBy: "Choose who paid for this expense." },
    });
  });

  it("reports all invalid fields at once", () => {
    const result = createExpense(
      draft({ description: "", amount: "0", paidBy: "", splitBetween: [] }),
      lagos,
      () => "e1",
    );
    expect(result.ok).toBe(false);
    expect(!result.ok && Object.keys(result.errors).sort()).toEqual([
      "amount",
      "description",
      "paidBy",
      "splitBetween",
    ]);
  });
});

describe("removeExpense", () => {
  const expense = (id: string, description: string): Expense => ({
    id,
    description,
    amountMinor: 100,
    paidBy: "p1",
    splitBetween: ["p1", "p2"],
    createdAt: "2026-12-20T00:00:00.000Z",
  });

  const group = (): Group => ({
    id: "g1",
    name: "Lagos trip",
    currency: "NGN",
    people,
    expenses: [expense("e1", "Dinner"), expense("e2", "Taxi"), expense("e3", "Hotel")],
  });

  it("[AC-4] removes exactly the named expense and keeps the others in their order", () => {
    const result = removeExpense(group(), "e2");
    expect(result.expenses.map((e) => e.id)).toEqual(["e1", "e3"]);
    expect(result.expenses).toEqual([expense("e1", "Dinner"), expense("e3", "Hotel")]);
    expect({ ...result, expenses: [] }).toEqual({ ...group(), expenses: [] });
  });

  it("[AC-4] does not change the group passed in", () => {
    const input = group();
    const snapshot = structuredClone(input);
    const originalExpenses = input.expenses;

    const result = removeExpense(input, "e1");

    expect(input).toEqual(snapshot);
    expect(input.expenses).toBe(originalExpenses);
    expect(result).not.toBe(input);
  });

  it("[AC-4] returns the group unchanged for an unknown id", () => {
    const input = group();
    const result = removeExpense(input, "missing");
    expect(result).toBe(input);
    expect(result).toEqual(group());
  });

  it("removes the last expense, leaving an empty list", () => {
    const only = { ...group(), expenses: [expense("e1", "Dinner")] };
    expect(removeExpense(only, "e1").expenses).toEqual([]);
  });
});

describe("restoreExpense", () => {
  const dinner: Expense = {
    id: "e1",
    description: "Dinner",
    amountMinor: 900000,
    paidBy: "p1",
    splitBetween: ["p1", "p2", "p3"],
    date: "2026-12-20",
    category: "Food and drink",
    note: "Jollof and suya",
    createdAt: "2026-12-20T19:00:00.000Z",
  };
  const taxi: Expense = {
    id: "e2",
    description: "Taxi",
    amountMinor: 300000,
    paidBy: "p2",
    splitBetween: ["p1", "p2"],
    shares: { p1: 100000, p2: 200000 },
    createdAt: "2026-12-21T08:00:00.000Z",
  };

  const group = (): Group => ({
    id: "g1",
    name: "Lagos trip",
    currency: "NGN",
    people,
    expenses: [dinner, taxi],
  });

  it("[AC-3] gives back an expense equal to the one removeExpense took away", () => {
    const original = group();
    const restored = restoreExpense(removeExpense(original, "e1"), dinner);

    expect(restored.expenses.find((e) => e.id === "e1")).toEqual(dinner);
    expect(restored.expenses).toHaveLength(original.expenses.length);
    expect([...restored.expenses].sort((a, b) => a.id.localeCompare(b.id))).toEqual(
      original.expenses,
    );
  });

  it("[AC-3] brings the balances back to the original group's", () => {
    const original = group();
    const removed = removeExpense(original, "e1");
    expect(computeBalances(removed)).not.toEqual(computeBalances(original));

    const restored = restoreExpense(removed, dinner);
    expect(computeBalances(restored)).toEqual(computeBalances(original));
  });

  it("[AC-3] changes nothing when the expense is already there", () => {
    const input = group();
    const result = restoreExpense(input, dinner);
    expect(result).toBe(input);
    expect(result).toEqual(group());
  });

  it("[AC-3] restoring twice counts the expense once", () => {
    const removed = removeExpense(group(), "e2");
    const once = restoreExpense(removed, taxi);
    expect(restoreExpense(once, taxi)).toBe(once);
    expect(once.expenses.filter((e) => e.id === "e2")).toHaveLength(1);
  });

  it("does not change the group passed in", () => {
    const input = removeExpense(group(), "e1");
    const snapshot = structuredClone(input);
    const originalExpenses = input.expenses;

    const result = restoreExpense(input, dinner);

    expect(input).toEqual(snapshot);
    expect(input.expenses).toBe(originalExpenses);
    expect(result).not.toBe(input);
  });
});

describe("updateExpense", () => {
  const existing: Expense = {
    id: "e1",
    description: "Dinner",
    amountMinor: 900000,
    paidBy: "p1",
    splitBetween: ["p1", "p2", "p3"],
    createdAt: "2026-12-20T00:00:00.000Z",
  };

  it("[AC-4] keeps existing id and createdAt and applies the new description, amount, payer and split", () => {
    const snapshot = structuredClone(existing);
    const result = updateExpense(
      draft({
        description: "  Supper  ",
        amount: "12000.50",
        paidBy: "p2",
        splitBetween: ["p3", "p1"],
      }),
      existing,
      lagos,
    );

    expect(result).toEqual({
      ok: true,
      expense: {
        id: "e1",
        description: "Supper",
        amountMinor: 1200050,
        paidBy: "p2",
        splitBetween: ["p1", "p3"],
        date: "2026-12-22",
        category: "Other",
        createdAt: "2026-12-20T00:00:00.000Z",
      },
    });
    expect(existing).toEqual(snapshot);
  });

  it("[AC-4] rejects a blank description just like createExpense", () => {
    const invalid = draft({ description: "   " });
    expect(updateExpense(invalid, existing, lagos)).toEqual(
      createExpense(invalid, lagos, () => "e1"),
    );
  });

  it.each(["", "0", "-3", "abc", "1.234"])(
    "[AC-4] rejects invalid amount %j just like createExpense",
    (amount) => {
      const invalid = draft({ amount });
      expect(updateExpense(invalid, existing, lagos)).toEqual(
        createExpense(invalid, lagos, () => "e1"),
      );
    },
  );

  it("[AC-4] rejects an unknown payer and empty split just like createExpense", () => {
    const badPayer = draft({ paidBy: "unknown" });
    expect(updateExpense(badPayer, existing, lagos)).toEqual(
      createExpense(badPayer, lagos, () => "e1"),
    );

    const emptySplit = draft({ splitBetween: [] });
    expect(updateExpense(emptySplit, existing, lagos)).toEqual(
      createExpense(emptySplit, lagos, () => "e1"),
    );
  });

  it("[AC-4] reports all invalid fields at once just like createExpense", () => {
    const allInvalid = draft({ description: "", amount: "0", paidBy: "", splitBetween: [] });
    expect(updateExpense(allInvalid, existing, lagos)).toEqual(
      createExpense(allInvalid, lagos, () => "e1"),
    );
  });
});

describe("exact split", () => {
  const exact = (exactAmounts: Record<string, string>, over: Partial<ExpenseDraft> = {}) =>
    draft({ splitMode: "exact", splitBetween: ["p1", "p2"], exactAmounts, ...over });

  it("stores each ticked person's part as shares in minor units, in the group's order", () => {
    const result = createExpense(
      exact({ p2: "3,000", p1: "6000" }, { splitBetween: ["p2", "p1"] }),
      lagos,
      () => "e1",
      () => "2026-12-20T00:00:00.000Z",
    );
    expect(result).toEqual({
      ok: true,
      expense: {
        id: "e1",
        description: "Dinner",
        amountMinor: 900000,
        paidBy: "p1",
        splitBetween: ["p1", "p2"],
        shares: { p1: 600000, p2: 300000 },
        date: "2026-12-22",
        category: "Other",
        createdAt: "2026-12-20T00:00:00.000Z",
      },
    });
    expect(result.ok && Object.keys(result.expense.shares ?? {})).toEqual(["p1", "p2"]);
  });

  it("refuses parts that do not add up to the amount, naming both totals", () => {
    const result = createExpense(exact({ p1: "6000", p2: "2000" }), lagos, () => "e1");
    expect(result).toEqual({
      ok: false,
      errors: { exactAmounts: "The amounts add up to ₦8,000.00, not ₦9,000.00." },
    });
  });

  it("formats the refusal in the group's currency", () => {
    const result = createExpense(
      exact({ p1: "10", p2: "2.5" }, { amount: "12" }),
      { people, currency: "GBP" },
      () => "e1",
    );
    expect(!result.ok && result.errors.exactAmounts).toBe(
      "The amounts add up to £12.50, not £12.00.",
    );
  });

  it.each(["", "0", "abc", "-1"])("refuses a ticked person whose part is %j", (part) => {
    const result = createExpense(exact({ p1: "9000", p2: part }), lagos, () => "e1");
    expect(result).toEqual({
      ok: false,
      errors: { exactAmounts: "Enter Bayo's part, such as 3000, or untick them under For whom." },
    });
  });

  it("refuses a ticked person with no part entered at all", () => {
    const result = createExpense(exact({ p1: "9000" }), lagos, () => "e1");
    expect(!result.ok && result.errors.exactAmounts).toMatch(/^Enter Bayo's part/);
  });

  it("ignores a part typed for someone who is not ticked", () => {
    const result = createExpense(exact({ p1: "6000", p2: "3000", p3: "500" }), lagos, () => "e1");
    expect(result.ok && result.expense.shares).toEqual({ p1: 600000, p2: 300000 });
  });

  it("does not check the total when the amount itself is invalid", () => {
    const result = createExpense(
      exact({ p1: "6000", p2: "3000" }, { amount: "" }),
      lagos,
      () => "e1",
    );
    expect(!result.ok && Object.keys(result.errors)).toEqual(["amount"]);
  });

  it("stores no shares in equal mode, even when parts were typed", () => {
    const result = createExpense(
      draft({ exactAmounts: { p1: "6000", p2: "3000" } }),
      lagos,
      () => "e1",
    );
    expect(result.ok && "shares" in result.expense).toBe(false);
  });

  it("updateExpense stores new parts, and switching back to equal drops them", () => {
    const existing: Expense = {
      id: "e1",
      description: "Dinner",
      amountMinor: 900000,
      paidBy: "p1",
      splitBetween: ["p1", "p2"],
      shares: { p1: 600000, p2: 300000 },
      createdAt: "2026-12-20T00:00:00.000Z",
    };

    const updated = updateExpense(exact({ p1: "4500", p2: "4,500.00" }), existing, lagos);
    expect(updated.ok && updated.expense.shares).toEqual({ p1: 450000, p2: 450000 });

    const equal = updateExpense(draft({ splitBetween: ["p1", "p2"] }), existing, lagos);
    expect(equal.ok && "shares" in equal.expense).toBe(false);

    const refused = updateExpense(exact({ p1: "6000", p2: "2000" }), existing, lagos);
    expect(refused).toEqual(createExpense(exact({ p1: "6000", p2: "2000" }), lagos, () => "e1"));
  });
});

describe("weighted split", () => {
  const byShares = (weights: Record<string, string>, over: Partial<ExpenseDraft> = {}) =>
    draft({ amount: "120000", splitMode: "shares", weights, ...over });
  const byPercent = (weights: Record<string, string>, over: Partial<ExpenseDraft> = {}) =>
    draft({ amount: "10000", splitMode: "percent", weights, ...over });

  it("divides the amount by shares and stores the parts as shares, in the group's order", () => {
    const result = createExpense(
      byShares({ p3: "1", p2: "1", p1: "2" }),
      lagos,
      () => "e1",
      () => "2026-12-20T00:00:00.000Z",
    );
    expect(result).toEqual({
      ok: true,
      expense: {
        id: "e1",
        description: "Dinner",
        amountMinor: 12000000,
        paidBy: "p1",
        splitBetween: ["p1", "p2", "p3"],
        shares: { p1: 6000000, p2: 3000000, p3: 3000000 },
        date: "2026-12-22",
        category: "Other",
        createdAt: "2026-12-20T00:00:00.000Z",
      },
    });
    expect(result.ok && Object.keys(result.expense.shares ?? {})).toEqual(["p1", "p2", "p3"]);
  });

  it("divides the amount by percentages, including ones with decimals", () => {
    const result = createExpense(byPercent({ p1: "50", p2: "25", p3: "25" }), lagos, () => "e1");
    expect(result.ok && result.expense.shares).toEqual({ p1: 500000, p2: 250000, p3: 250000 });

    const thirds = createExpense(
      byPercent({ p1: "33.33", p2: "33.33", p3: "33.34" }, { amount: "100" }),
      lagos,
      () => "e1",
    );
    expect(thirds.ok && thirds.expense.shares).toEqual({ p1: 3333, p2: 3333, p3: 3334 });
  });

  it("gives leftover minor units by largest remainder, so the parts add up to the amount", () => {
    const result = createExpense(
      byShares({ p1: "1", p2: "1", p3: "1" }, { amount: "10" }),
      lagos,
      () => "e1",
    );
    expect(result.ok && result.expense.shares).toEqual({ p1: 334, p2: 333, p3: 333 });
  });

  it("keeps a ticked person with zero shares, owing nothing", () => {
    const result = createExpense(byShares({ p1: "1", p2: "0", p3: "1" }), lagos, () => "e1");
    expect(result.ok && result.expense.shares).toEqual({ p1: 6000000, p2: 0, p3: 6000000 });
  });

  it.each([
    ["a fraction", { p1: "1.5", p2: "1", p3: "1" }],
    ["a negative number", { p1: "-1", p2: "1", p3: "1" }],
    ["a word", { p1: "two", p2: "1", p3: "1" }],
    ["a blank", { p1: "2", p2: "", p3: "1" }],
    ["nothing at all", { p1: "2", p2: "1" }],
    ["zero in total", { p1: "0", p2: "0", p3: "0" }],
  ])("refuses shares with %s", (_, weights) => {
    const result = createExpense(byShares(weights), lagos, () => "e1");
    expect(result).toEqual({
      ok: false,
      errors: { weights: "Give each person a whole number of shares, at least one in total." },
    });
  });

  it("refuses percentages that do not add up to 100, naming the total", () => {
    const result = createExpense(byPercent({ p1: "50", p2: "25", p3: "15" }), lagos, () => "e1");
    expect(result).toEqual({
      ok: false,
      errors: { weights: "The percentages add up to 90%, not 100%." },
    });

    const over = createExpense(byPercent({ p1: "50", p2: "25", p3: "25.5" }), lagos, () => "e1");
    expect(!over.ok && over.errors.weights).toBe("The percentages add up to 100.5%, not 100%.");
  });

  it.each(["", "abc", "-10", "12.345"])("refuses a ticked person whose percentage is %j", (pct) => {
    const result = createExpense(byPercent({ p1: "75", p2: "25", p3: pct }), lagos, () => "e1");
    expect(result).toEqual({
      ok: false,
      errors: { weights: "Enter Chi's percentage, such as 25, or untick them under For whom." },
    });
  });

  it("ignores a weight typed for someone who is not ticked", () => {
    const result = createExpense(
      byPercent({ p1: "50", p2: "50", p3: "40" }, { splitBetween: ["p1", "p2"] }),
      lagos,
      () => "e1",
    );
    expect(result.ok && result.expense.shares).toEqual({ p1: 500000, p2: 500000 });
  });

  it("still checks the weights when the amount is invalid, and reports both", () => {
    const result = createExpense(
      byPercent({ p1: "50", p2: "25", p3: "15" }, { amount: "" }),
      lagos,
      () => "e1",
    );
    expect(!result.ok && Object.keys(result.errors).sort()).toEqual(["amount", "weights"]);
  });

  it("does not read the weights in equal or exact mode", () => {
    const equal = createExpense(draft({ weights: { p1: "2" } }), lagos, () => "e1");
    expect(equal.ok && "shares" in equal.expense).toBe(false);

    const exact = createExpense(
      draft({
        splitMode: "exact",
        splitBetween: ["p1", "p2"],
        exactAmounts: { p1: "6000", p2: "3000" },
        weights: { p1: "x" },
      }),
      lagos,
      () => "e1",
    );
    expect(exact.ok && exact.expense.shares).toEqual({ p1: 600000, p2: 300000 });
  });

  it("updateExpense stores weighted parts and refuses bad weights just like createExpense", () => {
    const existing: Expense = {
      id: "e1",
      description: "Dinner",
      amountMinor: 900000,
      paidBy: "p1",
      splitBetween: ["p1", "p2", "p3"],
      createdAt: "2026-12-20T00:00:00.000Z",
    };

    const updated = updateExpense(byShares({ p1: "2", p2: "1", p3: "1" }), existing, lagos);
    expect(updated).toEqual({
      ok: true,
      expense: {
        ...existing,
        amountMinor: 12000000,
        shares: { p1: 6000000, p2: 3000000, p3: 3000000 },
        date: "2026-12-22",
        category: "Other",
      },
    });

    const refused = byPercent({ p1: "50", p2: "25", p3: "15" });
    expect(updateExpense(refused, existing, lagos)).toEqual(
      createExpense(refused, lagos, () => "e1"),
    );
  });
});

describe("expense date", () => {
  const existing: Expense = {
    id: "e1",
    description: "Taxi",
    amountMinor: 300000,
    paidBy: "p1",
    splitBetween: ["p1", "p2"],
    createdAt: "2026-12-24T09:00:00.000Z",
  };

  it("stores the day it was spent, which may be before the day it was entered", () => {
    const result = createExpense(
      draft({ date: "2026-12-22" }),
      lagos,
      () => "e1",
      () => "2026-12-24T09:00:00.000Z",
    );
    expect(result.ok && result.expense.date).toBe("2026-12-22");
    expect(result.ok && result.expense.createdAt).toBe("2026-12-24T09:00:00.000Z");
  });

  it.each(["", "   ", "2026-02-30", "2026-13-01", "22/12/2026", "2026-12-22T10:00"])(
    "refuses the date %j",
    (date) => {
      const result = createExpense(draft({ date }), lagos, () => "e1");
      expect(result).toEqual({
        ok: false,
        errors: { date: "Choose the date this was spent." },
      });
    },
  );

  it("reports a bad date alongside the other fields", () => {
    const result = createExpense(draft({ description: "", date: "" }), lagos, () => "e1");
    expect(result).toEqual({
      ok: false,
      errors: {
        description: "Say what the expense was for.",
        date: "Choose the date this was spent.",
      },
    });
  });

  it("updateExpense moves the date and keeps createdAt", () => {
    const result = updateExpense(draft({ date: "2026-12-25" }), existing, lagos);
    expect(result.ok && result.expense.date).toBe("2026-12-25");
    expect(result.ok && result.expense.createdAt).toBe(existing.createdAt);
  });

  it("updateExpense dates an expense saved before dates existed", () => {
    const result = updateExpense(draft({ date: "2026-12-23" }), existing, lagos);
    expect(result.ok && result.expense.date).toBe("2026-12-23");
  });

  it("updateExpense refuses a bad date just like createExpense", () => {
    const invalid = draft({ date: "2026-02-29" });
    expect(updateExpense(invalid, existing, lagos)).toEqual(
      createExpense(invalid, lagos, () => "e1"),
    );
  });

  it("expenseDate is the stored date when there is one", () => {
    expect(expenseDate({ ...existing, date: "2026-12-22" })).toBe("2026-12-22");
  });

  it("expenseDate falls back to the day of createdAt when there is no date", () => {
    expect(expenseDate(existing)).toBe("2026-12-24");
  });
});

describe("expense category", () => {
  const existing: Expense = {
    id: "e1",
    description: "Taxi",
    amountMinor: 300000,
    paidBy: "p1",
    splitBetween: ["p1", "p2"],
    date: "2026-12-22",
    createdAt: "2026-12-22T09:00:00.000Z",
  };

  it.each(CATEGORIES)("stores the category %j", (category) => {
    const result = createExpense(draft({ category }), lagos, () => "e1");
    expect(result.ok && result.expense.category).toBe(category);
  });

  it.each(["", "Fuel", "transport", " Transport"])("[AC-3] refuses the category %j", (category) => {
    const result = createExpense(draft({ category }), lagos, () => "e1");
    expect(result).toEqual({
      ok: false,
      errors: { category: "Choose a category from the list." },
    });
  });

  it("updateExpense changes the category and keeps createdAt", () => {
    const transport = { ...existing, category: "Transport" as const };
    const result = updateExpense(draft({ category: "Activities" }), transport, lagos);
    expect(result.ok && result.expense.category).toBe("Activities");
    expect(result.ok && result.expense.createdAt).toBe(existing.createdAt);
  });

  it("updateExpense gives a category to an expense saved before categories existed", () => {
    const result = updateExpense(draft({ category: "Transport" }), existing, lagos);
    expect(result.ok && result.expense.category).toBe("Transport");
  });

  it("updateExpense refuses an unknown category just like createExpense", () => {
    const invalid = draft({ category: "Fuel" });
    expect(updateExpense(invalid, existing, lagos)).toEqual(
      createExpense(invalid, lagos, () => "e1"),
    );
  });
});

describe("expense note", () => {
  const existing: Expense = {
    id: "e1",
    description: "Dinner",
    amountMinor: 1800000,
    paidBy: "p1",
    splitBetween: ["p1", "p2"],
    date: "2026-12-22",
    category: "Food and drink",
    note: "Includes Bayo's birthday cake",
    createdAt: "2026-12-22T09:00:00.000Z",
  };

  it("[AC-4] stores the note trimmed", () => {
    const result = createExpense(
      draft({ note: "  Includes Bayo's birthday cake \n" }),
      lagos,
      () => "e1",
    );
    expect(result.ok && result.expense.note).toBe("Includes Bayo's birthday cake");
  });

  it.each(["", "   ", "\n\t"])("[AC-4] stores no note at all for %j", (note) => {
    const result = createExpense(draft({ note }), lagos, () => "e1");
    expect(result.ok).toBe(true);
    expect(result.ok && "note" in result.expense).toBe(false);
  });

  it("[AC-4] accepts a note of exactly 200 characters", () => {
    const note = "x".repeat(200);
    const result = createExpense(draft({ note }), lagos, () => "e1");
    expect(result.ok && result.expense.note).toBe(note);
  });

  it("[AC-4] refuses a note of 201 characters", () => {
    const result = createExpense(draft({ note: "x".repeat(201) }), lagos, () => "e1");
    expect(result).toEqual({
      ok: false,
      errors: { note: "Keep the note to 200 characters." },
    });
  });

  it("[AC-4] counts the note after trimming, so spaces around 200 characters are fine", () => {
    const result = createExpense(draft({ note: ` ${"x".repeat(200)} ` }), lagos, () => "e1");
    expect(result.ok && result.expense.note).toBe("x".repeat(200));
  });

  it("updateExpense changes the note and keeps createdAt", () => {
    const result = updateExpense(draft({ note: "Chi pays her part in cash" }), existing, lagos);
    expect(result.ok && result.expense.note).toBe("Chi pays her part in cash");
    expect(result.ok && result.expense.createdAt).toBe(existing.createdAt);
  });

  it("updateExpense with the note cleared drops it", () => {
    const result = updateExpense(draft({ note: "  " }), existing, lagos);
    expect(result.ok).toBe(true);
    expect(result.ok && "note" in result.expense).toBe(false);
  });

  it("updateExpense refuses a note of 201 characters just like createExpense", () => {
    const invalid = draft({ note: "x".repeat(201) });
    expect(updateExpense(invalid, existing, lagos)).toEqual(
      createExpense(invalid, lagos, () => "e1"),
    );
  });
});

describe("sortExpenses", () => {
  const expense = (id: string, createdAt: string, date?: string): Expense => ({
    id,
    description: id,
    amountMinor: 100,
    paidBy: "p1",
    splitBetween: ["p1", "p2"],
    ...(date ? { date } : {}),
    createdAt,
  });

  it("[AC-4] puts the most recent date first, whatever order they were entered in", () => {
    const taxi = expense("taxi", "2026-12-24T09:00:00.000Z", "2026-12-22");
    const dinner = expense("dinner", "2026-12-24T09:01:00.000Z", "2026-12-24");
    const lunch = expense("lunch", "2026-12-24T09:02:00.000Z", "2026-12-23");
    expect(sortExpenses([taxi, dinner, lunch]).map((e) => e.id)).toEqual([
      "dinner",
      "lunch",
      "taxi",
    ]);
  });

  it("[AC-4] puts the one entered last first when two share a date", () => {
    const first = expense("first", "2026-12-22T09:00:00.000Z", "2026-12-22");
    const second = expense("second", "2026-12-22T18:00:00.000Z", "2026-12-22");
    expect(sortExpenses([first, second]).map((e) => e.id)).toEqual(["second", "first"]);
    expect(sortExpenses([second, first]).map((e) => e.id)).toEqual(["second", "first"]);
  });

  it("[AC-4] dates an expense with no date by the day of its createdAt", () => {
    const old = expense("old", "2026-12-23T12:00:00.000Z");
    const before = expense("before", "2026-12-25T08:00:00.000Z", "2026-12-22");
    const after = expense("after", "2026-12-20T08:00:00.000Z", "2026-12-24");
    const sameDay = expense("same-day", "2026-12-23T08:00:00.000Z", "2026-12-23");
    expect(sortExpenses([before, old, after, sameDay]).map((e) => e.id)).toEqual([
      "after",
      "old",
      "same-day",
      "before",
    ]);
  });

  it("[AC-4] returns a new array and does not change its input", () => {
    const input = [
      expense("a", "2026-12-20T00:00:00.000Z", "2026-12-20"),
      expense("b", "2026-12-20T00:01:00.000Z", "2026-12-21"),
    ];
    const snapshot = structuredClone(input);
    const sorted = sortExpenses(input);
    expect(sorted).not.toBe(input);
    expect(sorted.map((e) => e.id)).toEqual(["b", "a"]);
    expect(input).toEqual(snapshot);
  });

  it("returns an empty list for no expenses", () => {
    expect(sortExpenses([])).toEqual([]);
  });
});

describe("filterExpenses", () => {
  const expense = (id: string, over: Partial<Expense> = {}): Expense => ({
    id,
    description: "Expense",
    amountMinor: 100,
    paidBy: "p1",
    splitBetween: ["p1", "p2"],
    createdAt: "2026-12-20T00:00:00.000Z",
    ...over,
  });

  const taxiOut = expense("e1", { description: "Taxi to airport", category: "Transport" });
  const dinner = expense("e2", {
    description: "Dinner",
    category: "Food and drink",
    note: "Bayo's birthday",
  });
  const taxiHome = expense("e3", { description: "Taxi home", category: "Transport" });
  const tip = expense("e4", { description: "Tip for the TAXI driver" });
  const trip = [taxiOut, dinner, taxiHome, tip];

  it("[AC-4] matches the description ignoring case", () => {
    expect(filterExpenses(trip, { query: "taxi", category: "all", person: "all" })).toEqual([
      taxiOut,
      taxiHome,
      tip,
    ]);
    expect(filterExpenses(trip, { query: "DINNER", category: "all", person: "all" })).toEqual([
      dinner,
    ]);
  });

  it("[AC-4] matches the note ignoring case", () => {
    expect(filterExpenses(trip, { query: "BIRTHday", category: "all", person: "all" })).toEqual([
      dinner,
    ]);
  });

  it("[AC-4] keeps only the chosen category, counting an expense without one as Other", () => {
    expect(filterExpenses(trip, { query: "", category: "Food and drink", person: "all" })).toEqual([
      dinner,
    ]);
    expect(filterExpenses(trip, { query: "", category: "Other", person: "all" })).toEqual([tip]);
  });

  it("[AC-4] combines the text and the category", () => {
    expect(filterExpenses(trip, { query: "taxi", category: "Transport", person: "all" })).toEqual([
      taxiOut,
      taxiHome,
    ]);
    expect(
      filterExpenses(trip, { query: "taxi", category: "Food and drink", person: "all" }),
    ).toEqual([]);
  });

  it("[AC-4] keeps the order the expenses were given in", () => {
    const reversed = [...trip].reverse();
    expect(filterExpenses(reversed, { query: "taxi", category: "all", person: "all" })).toEqual([
      tip,
      taxiHome,
      taxiOut,
    ]);
  });

  it("[AC-4] returns everything for an empty or blank query with all", () => {
    expect(filterExpenses(trip, { query: "", category: "all", person: "all" })).toEqual(trip);
    expect(filterExpenses(trip, { query: "   ", category: "all", person: "all" })).toEqual(trip);
  });

  describe("by person", () => {
    // Ada paid dinner for all three, Bayo paid the taxi for Ada and himself, and
    // Chi paid for snacks only she had.
    const lagosDinner = expense("d", {
      description: "Dinner",
      category: "Food and drink",
      paidBy: "ada",
      splitBetween: ["ada", "bayo", "chi"],
    });
    const lagosTaxi = expense("t", {
      description: "Taxi",
      category: "Transport",
      paidBy: "bayo",
      splitBetween: ["ada", "bayo"],
    });
    const lagosSnacks = expense("s", {
      description: "Snacks",
      category: "Food and drink",
      paidBy: "chi",
      splitBetween: ["chi"],
    });
    // Ada paid for a gift for Bayo and Chi and has no part in it.
    const gift = expense("g", {
      description: "Gift",
      paidBy: "ada",
      splitBetween: ["bayo", "chi"],
    });
    const lagos = [lagosDinner, lagosTaxi, lagosSnacks, gift];

    it("[AC-3] keeps an expense the person paid even when they have no part in it", () => {
      expect(filterExpenses([gift], { query: "", category: "all", person: "ada" })).toEqual([gift]);
    });

    it("[AC-3] keeps an expense the person has a part in but did not pay", () => {
      expect(filterExpenses([lagosTaxi], { query: "", category: "all", person: "ada" })).toEqual([
        lagosTaxi,
      ]);
    });

    it("[AC-3] drops an expense the person neither paid nor has a part in", () => {
      expect(filterExpenses([lagosTaxi], { query: "", category: "all", person: "chi" })).toEqual(
        [],
      );
      expect(filterExpenses(lagos, { query: "", category: "all", person: "chi" })).toEqual([
        lagosDinner,
        lagosSnacks,
        gift,
      ]);
    });

    it('[AC-3] keeps everyone\'s expenses for "all"', () => {
      expect(filterExpenses(lagos, { query: "", category: "all", person: "all" })).toEqual(lagos);
    });

    it("[AC-3] combines the person with the text and the category", () => {
      expect(filterExpenses(lagos, { query: "snack", category: "all", person: "chi" })).toEqual([
        lagosSnacks,
      ]);
      expect(filterExpenses(lagos, { query: "taxi", category: "all", person: "chi" })).toEqual([]);
      expect(
        filterExpenses(lagos, { query: "", category: "Food and drink", person: "chi" }),
      ).toEqual([lagosDinner, lagosSnacks]);
      expect(
        filterExpenses(lagos, { query: "", category: "Food and drink", person: "bayo" }),
      ).toEqual([lagosDinner]);
      expect(
        filterExpenses(lagos, { query: "dinner", category: "Transport", person: "ada" }),
      ).toEqual([]);
    });
  });

  it("returns nothing when no expense matches, and leaves the input as it was", () => {
    const snapshot = structuredClone(trip);
    expect(filterExpenses(trip, { query: "hotel", category: "all", person: "all" })).toEqual([]);
    expect(trip).toEqual(snapshot);
  });
});

describe("draftFromExpense", () => {
  const taxi: Expense = {
    id: "e1",
    description: "Taxi",
    amountMinor: 300000,
    paidBy: "p2",
    splitBetween: ["p1", "p2"],
    date: "2026-12-20",
    category: "Transport",
    note: "Airport run",
    createdAt: "2026-12-20T07:30:00.000Z",
  };

  it("[AC-3] copies description, amount, payer, split, category and note, dated the given day", () => {
    expect(draftFromExpense(taxi, "2026-12-27")).toEqual({
      description: "Taxi",
      amount: "3000.00",
      date: "2026-12-27",
      category: "Transport",
      note: "Airport run",
      paidBy: "p2",
      splitBetween: ["p1", "p2"],
      splitMode: "equal",
      exactAmounts: {},
      weights: {},
    });
  });

  it("[AC-3] copies an exact split as the same parts", () => {
    const split: Expense = { ...taxi, shares: { p1: 100050, p2: 199950 } };
    const copy = draftFromExpense(split, "2026-12-27");
    expect(copy.splitMode).toBe("exact");
    expect(copy.exactAmounts).toEqual({ p1: "1000.50", p2: "1999.50" });
  });

  it("[AC-3] gives an expense saved before categories and notes existed Other and no note", () => {
    const older: Expense = {
      id: "e0",
      description: "Taxi",
      amountMinor: 300000,
      paidBy: "p2",
      splitBetween: ["p1", "p2"],
      createdAt: "2026-12-20T07:30:00.000Z",
    };
    const copy = draftFromExpense(older, "2026-12-27");
    expect(copy.category).toBe("Other");
    expect(copy.note).toBe("");
  });

  it("[AC-3] passed to createExpense, gives a valid expense with a new id and the original unchanged", () => {
    const split: Expense = { ...taxi, shares: { p1: 100050, p2: 199950 } };
    const snapshot = structuredClone(split);
    const result = createExpense(
      draftFromExpense(split, "2026-12-27"),
      lagos,
      () => "e2",
      () => "2026-12-27T08:00:00.000Z",
    );

    expect(result).toEqual({
      ok: true,
      expense: {
        id: "e2",
        description: "Taxi",
        amountMinor: 300000,
        paidBy: "p2",
        splitBetween: ["p1", "p2"],
        shares: { p1: 100050, p2: 199950 },
        date: "2026-12-27",
        category: "Transport",
        note: "Airport run",
        createdAt: "2026-12-27T08:00:00.000Z",
      },
    });
    expect(split).toEqual(snapshot);
  });

  it("[AC-3] does not share the split list with the expense it was made from", () => {
    const copy = draftFromExpense(taxi, "2026-12-27");
    copy.splitBetween.push("p3");
    expect(taxi.splitBetween).toEqual(["p1", "p2"]);
  });
});
