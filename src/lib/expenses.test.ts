import { describe, expect, it } from "vitest";

import { createExpense, removeExpense, updateExpense, type ExpenseDraft } from "./expenses";
import type { Expense, Group, Person } from "./groups";

const people: Person[] = [
  { id: "p1", name: "Ada" },
  { id: "p2", name: "Bayo" },
  { id: "p3", name: "Chi" },
];

const lagos = { people, currency: "NGN" as const };

const draft = (over: Partial<ExpenseDraft> = {}): ExpenseDraft => ({
  description: "Dinner",
  amount: "9000",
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

  it.each(["", "0", "-3", "abc", "1.234"])("refuses invalid amount %j", (amount) => {
    const result = createExpense(draft({ amount }), lagos, () => "e1");
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors.amount).toMatch(/positive amount/i);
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
      },
    });

    const refused = byPercent({ p1: "50", p2: "25", p3: "15" });
    expect(updateExpense(refused, existing, lagos)).toEqual(
      createExpense(refused, lagos, () => "e1"),
    );
  });
});
