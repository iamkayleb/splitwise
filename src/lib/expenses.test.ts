import { describe, expect, it } from "vitest";

import { createExpense, removeExpense, type ExpenseDraft } from "./expenses";
import type { Expense, Group, Person } from "./groups";

const people: Person[] = [
  { id: "p1", name: "Ada" },
  { id: "p2", name: "Bayo" },
  { id: "p3", name: "Chi" },
];

const draft = (over: Partial<ExpenseDraft> = {}): ExpenseDraft => ({
  description: "Dinner",
  amount: "9000",
  paidBy: "p1",
  splitBetween: ["p1", "p2", "p3"],
  ...over,
});

describe("createExpense", () => {
  it("builds an expense with trimmed description, minor-unit amount, and normalized split order", () => {
    const result = createExpense(
      draft({ description: "  Dinner  ", splitBetween: ["p3", "p1"] }),
      people,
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
    const result = createExpense(draft({ description: "   " }), people, () => "e1");
    expect(result).toEqual({
      ok: false,
      errors: { description: "Say what the expense was for." },
    });
  });

  it.each(["", "0", "-3", "abc", "1.234"])("refuses invalid amount %j", (amount) => {
    const result = createExpense(draft({ amount }), people, () => "e1");
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors.amount).toMatch(/positive amount/i);
  });

  it("refuses when nobody is selected under For whom", () => {
    const result = createExpense(draft({ splitBetween: [] }), people, () => "e1");
    expect(result).toEqual({
      ok: false,
      errors: { splitBetween: "Select at least one person under For whom." },
    });
  });

  it("refuses an unknown payer", () => {
    const result = createExpense(draft({ paidBy: "unknown" }), people, () => "e1");
    expect(result).toEqual({
      ok: false,
      errors: { paidBy: "Choose who paid for this expense." },
    });
  });

  it("reports all invalid fields at once", () => {
    const result = createExpense(
      { description: "", amount: "0", paidBy: "", splitBetween: [] },
      people,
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
