import { describe, expect, it } from "vitest";

import { computeBalances } from "./balances";
import type { Expense, Group } from "./groups";

function expense(
  id: string,
  amountMinor: number,
  paidBy: string,
  splitBetween: string[],
  shares?: Record<string, number>,
): Expense {
  return {
    id,
    description: id,
    amountMinor,
    paidBy,
    splitBetween,
    ...(shares ? { shares } : {}),
    createdAt: "2026-12-20T00:00:00.000Z",
  };
}

function lagosTrip(expenses: Expense[], extraPeople: string[] = []): Group {
  return {
    id: "g1",
    name: "Lagos trip",
    currency: "NGN",
    people: [
      { id: "ada", name: "Ada" },
      { id: "bayo", name: "Bayo" },
      { id: "chi", name: "Chi" },
      ...extraPeople.map((name) => ({ id: name.toLowerCase(), name })),
    ],
    expenses,
  };
}

const sum = (balances: Map<string, number>) =>
  Array.from(balances.values()).reduce((total, value) => total + value, 0);

describe("computeBalances", () => {
  it("[AC-3] Dinner 9000 by Ada for all three and Taxi 3000 by Bayo for Ada and Bayo", () => {
    const balances = computeBalances(
      lagosTrip([
        expense("dinner", 900000, "ada", ["ada", "bayo", "chi"]),
        expense("taxi", 300000, "bayo", ["ada", "bayo"]),
      ]),
    );
    expect(Array.from(balances.entries())).toEqual([
      ["ada", 450000],
      ["bayo", -150000],
      ["chi", -300000],
    ]);
    expect(sum(balances)).toBe(0);
  });

  it("[AC-3] sums to exactly 0 when 1000 does not split evenly among 3 people", () => {
    const balances = computeBalances(
      lagosTrip([expense("e1", 1000, "ada", ["ada", "bayo", "chi"])]),
    );
    // Ada's share takes the leftover minor unit (334), so she is owed 1000 - 334.
    expect(Array.from(balances.entries())).toEqual([
      ["ada", 666],
      ["bayo", -333],
      ["chi", -333],
    ]);
    expect(sum(balances)).toBe(0);
  });

  it("[AC-3] sums to exactly 0 across many uneven expenses and payers", () => {
    const people = ["ada", "bayo", "chi"];
    const expenses: Expense[] = [];
    for (const [index, amount] of [1, 2, 7, 1000, 999, 123457, 10].entries()) {
      const payer = people[index % 3]!;
      const forWhom = people.slice(0, (index % 3) + 1);
      expenses.push(expense(`e${index}`, amount, payer, forWhom));
    }
    expect(sum(computeBalances(lagosTrip(expenses)))).toBe(0);
  });

  it("[AC-3] gives a person in no expense a balance of 0", () => {
    const balances = computeBalances(
      lagosTrip([expense("dinner", 900000, "ada", ["ada", "bayo", "chi"])], ["Dayo"]),
    );
    expect(balances.get("dayo")).toBe(0);
    expect(sum(balances)).toBe(0);
  });

  it("[AC-3] owes a payer all of an expense they are not part of", () => {
    const balances = computeBalances(lagosTrip([expense("taxi", 300000, "chi", ["ada", "bayo"])]));
    expect(balances.get("chi")).toBe(300000);
    expect(balances.get("ada")).toBe(-150000);
    expect(balances.get("bayo")).toBe(-150000);
  });

  it("lists every person at 0, in the group's order, when there are no expenses", () => {
    expect(Array.from(computeBalances(lagosTrip([])).entries())).toEqual([
      ["ada", 0],
      ["bayo", 0],
      ["chi", 0],
    ]);
  });

  it("skips an expense split between nobody rather than creating money", () => {
    const balances = computeBalances(lagosTrip([expense("odd", 500, "ada", [])]));
    expect(Array.from(balances.values())).toEqual([0, 0, 0]);
  });

  it("keeps the total at 0 when an expense names someone no longer in the group", () => {
    const balances = computeBalances(lagosTrip([expense("e1", 900, "ada", ["ada", "gone"])]));
    expect(balances.get("ada")).toBe(450);
    expect(balances.get("gone")).toBe(-450);
    expect(sum(balances)).toBe(0);
  });

  it("[AC-4] debits each person exactly their share when the expense has shares", () => {
    const balances = computeBalances(
      lagosTrip([expense("dinner", 900000, "ada", ["ada", "bayo"], { ada: 600000, bayo: 300000 })]),
    );
    expect(Array.from(balances.entries())).toEqual([
      ["ada", 300000],
      ["bayo", -300000],
      ["chi", 0],
    ]);
    expect(sum(balances)).toBe(0);
  });

  it("[AC-4] still splits an expense without shares equally", () => {
    const balances = computeBalances(
      lagosTrip([expense("dinner", 900000, "ada", ["ada", "bayo"])]),
    );
    expect(Array.from(balances.entries())).toEqual([
      ["ada", 450000],
      ["bayo", -450000],
      ["chi", 0],
    ]);
    expect(sum(balances)).toBe(0);
  });

  it("[AC-4] sums to 0 when expenses with and without shares are mixed", () => {
    const balances = computeBalances(
      lagosTrip([
        expense("dinner", 900000, "ada", ["ada", "bayo"], { ada: 600000, bayo: 300000 }),
        expense("taxi", 1000, "chi", ["ada", "bayo", "chi"]),
        expense("hotel", 1234567, "bayo", ["ada", "chi"], { ada: 1, chi: 1234566 }),
      ]),
    );
    expect(Array.from(balances.entries())).toEqual([
      // Ada: paid 900000, owes 600000 + 334 (taxi leftover) + 1.
      ["ada", 299665],
      // Bayo: paid 1234567, owes 300000 + 333.
      ["bayo", 934234],
      // Chi: paid 1000, owes 333 + 1234566.
      ["chi", -1233899],
    ]);
    expect(sum(balances)).toBe(0);
  });
});
