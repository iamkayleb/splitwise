import { describe, expect, it } from "vitest";

import type { Expense } from "./groups";
import { expenseShares, splitEqually } from "./split";

describe("splitEqually", () => {
  it("[AC-4] splits 900000 across 3 people into 300000 each", () => {
    const shares = splitEqually(900000, ["a", "b", "c"]);
    expect(Array.from(shares.entries())).toEqual([
      ["a", 300000],
      ["b", 300000],
      ["c", 300000],
    ]);
  });

  it("[AC-4] splits 1000 across 3 people into 334, 333, 333 with the leftover cent first", () => {
    const shares = splitEqually(1000, ["a", "b", "c"]);
    expect(Array.from(shares.entries())).toEqual([
      ["a", 334],
      ["b", 333],
      ["c", 333],
    ]);
  });

  it("[AC-4] distributes multiple leftover cents in the given order and preserves the sum", () => {
    const two = splitEqually(2, ["c", "a", "b"]);
    expect(Array.from(two.entries())).toEqual([
      ["c", 1],
      ["a", 1],
      ["b", 0],
    ]);
  });

  it("[AC-4] always sums to the amount, including 1 cent among 3 people", () => {
    const oneCent = splitEqually(1, ["a", "b", "c"]);
    expect(Array.from(oneCent.entries())).toEqual([
      ["a", 1],
      ["b", 0],
      ["c", 0],
    ]);
    const total = Array.from(oneCent.values()).reduce((sum, value) => sum + value, 0);
    expect(total).toBe(1);

    for (const amount of [0, 1, 2, 7, 100, 999, 123456]) {
      for (const people of [["a"], ["a", "b"], ["a", "b", "c", "d", "e"]]) {
        const shares = splitEqually(amount, people);
        const sum = Array.from(shares.values()).reduce((acc, v) => acc + v, 0);
        expect(sum).toBe(amount);
      }
    }
  });

  it("[AC-4] throws when given an empty id list", () => {
    expect(() => splitEqually(1000, [])).toThrow();
  });

  it("throws on negative, non-integer, or duplicate ids", () => {
    expect(() => splitEqually(-1, ["a", "b"])).toThrow(RangeError);
    expect(() => splitEqually(10.5, ["a", "b"])).toThrow(RangeError);
    expect(() => splitEqually(100, ["a", "a"])).toThrow();
  });
});

describe("expenseShares", () => {
  const dinner: Expense = {
    id: "e1",
    description: "Dinner",
    amountMinor: 900000,
    paidBy: "ada",
    splitBetween: ["ada", "bayo"],
    createdAt: "2026-12-20T00:00:00.000Z",
  };

  it("gives the stored shares when the expense has them", () => {
    const shares = expenseShares({ ...dinner, shares: { ada: 600000, bayo: 300000 } });
    expect(Array.from(shares.entries())).toEqual([
      ["ada", 600000],
      ["bayo", 300000],
    ]);
  });

  it("splits equally when the expense has no shares", () => {
    expect(expenseShares(dinner)).toEqual(splitEqually(900000, ["ada", "bayo"]));
  });
});
