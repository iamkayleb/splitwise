import { describe, expect, it } from "vitest";

import type { Expense } from "./groups";
import { expenseShares, splitByWeights, splitEqually } from "./split";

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

const sum = (shares: Map<string, number>) =>
  Array.from(shares.values()).reduce((total, part) => total + part, 0);

describe("splitByWeights", () => {
  it("[AC-4] divides 1000 by weights 1, 1, 1 into 334, 333, 333", () => {
    const shares = splitByWeights(1000, [
      ["a", 1],
      ["b", 1],
      ["c", 1],
    ]);
    expect(Array.from(shares.entries())).toEqual([
      ["a", 334],
      ["b", 333],
      ["c", 333],
    ]);
  });

  it("[AC-4] divides exactly in proportion when it can: 2, 1, 1 shares of 12000000", () => {
    const shares = splitByWeights(12000000, [
      ["ada", 2],
      ["bayo", 1],
      ["chi", 1],
    ]);
    expect(Array.from(shares.entries())).toEqual([
      ["ada", 6000000],
      ["bayo", 3000000],
      ["chi", 3000000],
    ]);
  });

  it("[AC-4] gives leftovers to the largest remainders, not to whoever comes first", () => {
    // 100 × 1/6 = 16.67, 100 × 2/6 = 33.33, 100 × 3/6 = 50: only the first has
    // a large remainder, so it gets the one leftover unit.
    const shares = splitByWeights(100, [
      ["a", 1],
      ["b", 2],
      ["c", 3],
    ]);
    expect(Array.from(shares.entries())).toEqual([
      ["a", 17],
      ["b", 33],
      ["c", 50],
    ]);

    // 10 × 3/7 = 4.29, 10 × 3/7 = 4.29, 10 × 1/7 = 1.43: the last person has
    // the largest remainder even though it comes last.
    expect(
      Array.from(
        splitByWeights(10, [
          ["a", 3],
          ["b", 3],
          ["c", 1],
        ]).entries(),
      ),
    ).toEqual([
      ["a", 4],
      ["b", 4],
      ["c", 2],
    ]);
  });

  it("[AC-4] breaks ties between equal remainders in weights order", () => {
    const shares = splitByWeights(2, [
      ["c", 1],
      ["a", 1],
      ["b", 1],
    ]);
    expect(Array.from(shares.entries())).toEqual([
      ["c", 1],
      ["a", 1],
      ["b", 0],
    ]);
  });

  it("[AC-4] always sums to the amount", () => {
    const weightSets: [string, number][][] = [
      [["a", 1]],
      [
        ["a", 1],
        ["b", 1],
      ],
      [
        ["a", 2],
        ["b", 1],
        ["c", 1],
      ],
      [
        ["a", 3333],
        ["b", 3333],
        ["c", 3334],
      ],
      [
        ["a", 7],
        ["b", 0],
        ["c", 5],
        ["d", 11],
        ["e", 1],
      ],
    ];
    for (const amount of [0, 1, 2, 7, 100, 999, 123456, 9007199254740991]) {
      for (const weights of weightSets) {
        expect(sum(splitByWeights(amount, weights))).toBe(amount);
      }
    }
  });

  it("gives nothing to a weight of zero", () => {
    const shares = splitByWeights(1001, [
      ["a", 1],
      ["b", 0],
      ["c", 1],
    ]);
    expect(Array.from(shares.entries())).toEqual([
      ["a", 501],
      ["b", 0],
      ["c", 500],
    ]);
  });

  it("matches splitEqually when every weight is the same", () => {
    for (const amount of [1, 2, 1000, 99999]) {
      const ids = ["a", "b", "c", "d"];
      expect(
        splitByWeights(
          amount,
          ids.map((id) => [id, 5]),
        ),
      ).toEqual(splitEqually(amount, ids));
    }
  });

  it("throws on no people, a bad amount, bad weights, a zero total, or duplicate ids", () => {
    expect(() => splitByWeights(1000, [])).toThrow();
    expect(() => splitByWeights(-1, [["a", 1]])).toThrow(RangeError);
    expect(() => splitByWeights(10.5, [["a", 1]])).toThrow(RangeError);
    expect(() => splitByWeights(100, [["a", -1]])).toThrow(RangeError);
    expect(() => splitByWeights(100, [["a", 1.5]])).toThrow(RangeError);
    expect(() =>
      splitByWeights(100, [
        ["a", 0],
        ["b", 0],
      ]),
    ).toThrow(RangeError);
    expect(() =>
      splitByWeights(100, [
        ["a", 1],
        ["a", 1],
      ]),
    ).toThrow();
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
