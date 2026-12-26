import { describe, expect, it } from "vitest";

import { paymentsFor, settleUp, type Payment } from "./settle";

function applyPayments(balances: Map<string, number>, payments: Payment[]): Map<string, number> {
  const after = new Map(balances);
  for (const payment of payments) {
    after.set(payment.from, (after.get(payment.from) ?? 0) + payment.amountMinor);
    after.set(payment.to, (after.get(payment.to) ?? 0) - payment.amountMinor);
  }
  return after;
}

function assertValidSettlement(
  balances: Map<string, number>,
  order: string[],
  payments: Payment[],
) {
  for (const payment of payments) {
    expect(Number.isInteger(payment.amountMinor)).toBe(true);
    expect(payment.amountMinor).toBeGreaterThan(0);
    expect(payment.from).not.toBe(payment.to);
  }

  const settled = applyPayments(balances, payments);
  for (const value of settled.values()) {
    expect(value).toBe(0);
  }

  // Deterministic: repeating the call produces identical output.
  expect(settleUp(new Map(balances), [...order])).toEqual(payments);
}

describe("settleUp", () => {
  it("[AC-3] settles Lagos trip balances to zero with positive integers and no self-payments", () => {
    const balances = new Map([
      ["ada", 450000],
      ["bayo", -150000],
      ["chi", -300000],
    ]);
    const order = ["ada", "bayo", "chi"];

    const payments = settleUp(balances, order);
    assertValidSettlement(balances, order, payments);
    expect(payments).toEqual([
      { from: "chi", to: "ada", amountMinor: 300000 },
      { from: "bayo", to: "ada", amountMinor: 150000 },
    ]);
  });

  it("[AC-3] returns an empty plan when everyone is already settled up", () => {
    const balances = new Map([
      ["ada", 0],
      ["bayo", 0],
      ["chi", 0],
    ]);
    const order = ["ada", "bayo", "chi"];

    const payments = settleUp(balances, order);
    expect(payments).toEqual([]);
    assertValidSettlement(balances, order, payments);
  });

  it("[AC-3] satisfies invariants across uneven splits, extra ids, and varied group sizes", () => {
    const cases: Array<{ balances: [string, number][]; order: string[] }> = [
      { balances: [], order: [] },
      {
        balances: [
          ["a", 666],
          ["b", -333],
          ["c", -333],
        ],
        order: ["a", "b", "c"],
      },
      {
        balances: [
          ["a", -125],
          ["b", -275],
          ["c", -400],
          ["d", 300],
          ["e", 500],
        ],
        order: ["a", "b", "c", "d", "e"],
      },
      {
        // Includes an id missing from `order`, a zero balance, and duplicate ids in `order`.
        balances: [
          ["a", 0],
          ["b", 1000],
          ["gone", -1000],
        ],
        order: ["a", "b", "a"],
      },
      {
        // 17+ non-zero entries without exact opposite pairs exercises the greedy fallback.
        balances: [
          ...Array.from({ length: 16 }, (_, i) => [`d${i}`, -(100 + i)] as [string, number]),
          ["creditor", 16 * 100 + (15 * 16) / 2],
        ],
        order: [...Array.from({ length: 16 }, (_, i) => `d${i}`), "creditor"],
      },
    ];

    for (const testCase of cases) {
      const balances = new Map(testCase.balances);
      const payments = settleUp(balances, testCase.order);
      assertValidSettlement(balances, testCase.order, payments);
    }
  });

  it("[AC-4] finds the minimum number of payments (3 instead of greedy 4)", () => {
    const balances = new Map([
      ["A", -400],
      ["B", 400],
      ["C", -300],
      ["D", -200],
      ["E", 500],
    ]);
    const order = ["A", "B", "C", "D", "E"];

    const payments = settleUp(balances, order);
    assertValidSettlement(balances, order, payments);
    expect(payments).toEqual([
      { from: "A", to: "B", amountMinor: 400 },
      { from: "C", to: "E", amountMinor: 300 },
      { from: "D", to: "E", amountMinor: 200 },
    ]);
  });

  it("[AC-4] finds minimum payments via subset partitioning even with no exact opposite pairs", () => {
    // Two disjoint 3-person zero-sum subsets: {A,B,C} and {D,E,F} -> optimal is 4 payments.
    // Pairing largest debtor A (-1000) with largest creditor E (+700) takes 5 payments.
    const balances = new Map([
      ["A", -1000],
      ["B", 600],
      ["C", 400],
      ["D", -900],
      ["E", 700],
      ["F", 200],
    ]);
    const order = ["A", "B", "C", "D", "E", "F"];

    const payments = settleUp(balances, order);
    assertValidSettlement(balances, order, payments);
    expect(payments).toHaveLength(4);
  });

  it("[AC-3] returns identical output regardless of Map insertion order when group order is fixed", () => {
    const order = ["ada", "bayo", "chi", "dayo"];
    const forward = new Map<string, number>([
      ["ada", 450000],
      ["bayo", -150000],
      ["chi", -300000],
    ]);
    const reversed = new Map<string, number>([
      ["chi", -300000],
      ["bayo", -150000],
      ["ada", 450000],
    ]);

    const expected = settleUp(forward, order);
    assertValidSettlement(forward, order, expected);
    // "dayo" is in `order` but omitted from `balances`, treated as 0.
    expect(settleUp(reversed, order)).toEqual(expected);
  });

  it("[AC-3] breaks equal-amount ties deterministically using the group order", () => {
    // Creditor appears before debtor in exact-pair matching, plus equal-amount sorting by `from`.
    const byFrom = settleUp(
      new Map([
        ["a", 300],
        ["b", -300],
        ["c", -300],
        ["d", 300],
      ]),
      ["a", "b", "c", "d"],
    );
    expect(byFrom).toEqual([
      { from: "b", to: "a", amountMinor: 300 },
      { from: "c", to: "d", amountMinor: 300 },
    ]);

    // Equal-amount payments with the same debtor sort by creditor order.
    const byTo = settleUp(
      new Map([
        ["a", -600],
        ["b", 300],
        ["c", 300],
      ]),
      ["a", "b", "c"],
    );
    expect(byTo).toEqual([
      { from: "a", to: "b", amountMinor: 300 },
      { from: "a", to: "c", amountMinor: 300 },
    ]);
  });

  it("rejects non-integer balances or balances that do not sum to zero", () => {
    expect(() => settleUp(new Map([["a", 10.5]]), ["a"])).toThrow(RangeError);
    expect(() =>
      settleUp(
        new Map([
          ["a", 100],
          ["b", -50],
        ]),
        ["a", "b"],
      ),
    ).toThrow(RangeError);
  });
});

describe("paymentsFor", () => {
  const plan: Payment[] = [
    { from: "bayo", to: "ada", amountMinor: 500000 },
    { from: "chi", to: "dayo", amountMinor: 300000 },
    { from: "ada", to: "chi", amountMinor: 200000 },
    { from: "dayo", to: "bayo", amountMinor: 100000 },
  ];

  it("[AC-4] returns exactly the payments a person pays or receives, in the plan's order", () => {
    expect(paymentsFor(plan, "ada")).toEqual([plan[0], plan[2]]);
    expect(paymentsFor(plan, "bayo")).toEqual([plan[0], plan[3]]);
    expect(paymentsFor(plan, "chi")).toEqual([plan[1], plan[2]]);
    expect(paymentsFor(plan, "dayo")).toEqual([plan[1], plan[3]]);
  });

  it("[AC-4] returns nothing for a person not in the plan", () => {
    expect(paymentsFor(plan, "efe")).toEqual([]);
    expect(paymentsFor([], "ada")).toEqual([]);
  });

  it("[AC-4] keeps the order settleUp produces", () => {
    const balances = new Map([
      ["ada", 600000],
      ["bayo", -300000],
      ["chi", -300000],
    ]);
    const settled = settleUp(balances, ["ada", "bayo", "chi"]);

    expect(paymentsFor(settled, "ada")).toEqual(settled);
    expect(paymentsFor(settled, "bayo")).toEqual([
      { from: "bayo", to: "ada", amountMinor: 300000 },
    ]);
    expect(paymentsFor(settled, "chi")).toEqual([{ from: "chi", to: "ada", amountMinor: 300000 }]);
  });
});
