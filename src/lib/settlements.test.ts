import { describe, expect, it } from "vitest";

import { computeBalances } from "./balances";
import type { Expense, Group, Settlement } from "./groups";
import {
  recordAllSettlements,
  recordSettlement,
  recordTypedSettlement,
  removeSettlement,
  sortSettlements,
} from "./settlements";

const lagosTrip = (over: Partial<Group> = {}): Group => ({
  id: "g1",
  name: "Lagos trip",
  currency: "NGN",
  people: [
    { id: "ada", name: "Ada" },
    { id: "bayo", name: "Bayo" },
    { id: "chi", name: "Chi" },
  ],
  expenses: [
    {
      id: "e1",
      description: "Dinner",
      amountMinor: 900000,
      paidBy: "ada",
      splitBetween: ["ada", "bayo", "chi"],
      createdAt: "2026-12-20T00:00:00.000Z",
    },
  ],
  ...over,
});

// Midday, so the local calendar day is 22 December in every timezone a test runs in.
const now = new Date(2026, 11, 22, 12, 0, 0);
const newId = () => "s1";

describe("recordSettlement", () => {
  it("records the payment last, dated today, leaving everything else as it was", () => {
    const group = lagosTrip();
    expect(
      recordSettlement(group, { from: "bayo", to: "ada", amountMinor: 300000 }, newId, now),
    ).toEqual({
      ok: true,
      group: {
        ...group,
        settlements: [
          {
            id: "s1",
            from: "bayo",
            to: "ada",
            amountMinor: 300000,
            date: "2026-12-22",
            createdAt: now.toISOString(),
          },
        ],
      },
    });
  });

  it("keeps payments already recorded, in the order they were recorded", () => {
    const earlier = {
      id: "s0",
      from: "chi",
      to: "ada",
      amountMinor: 100000,
      date: "2026-12-21",
      createdAt: "2026-12-21T09:00:00.000Z",
    };
    const result = recordSettlement(
      lagosTrip({ settlements: [earlier] }),
      { from: "bayo", to: "ada", amountMinor: 300000 },
      newId,
      now,
    );
    expect(result.ok && result.group.settlements?.map((s) => s.id)).toEqual(["s0", "s1"]);
  });

  it("does not change the group passed in", () => {
    const group = lagosTrip();
    recordSettlement(group, { from: "bayo", to: "ada", amountMinor: 300000 }, newId, now);
    expect(group).toEqual(lagosTrip());
  });

  it("refuses a payment from someone to themselves", () => {
    expect(
      recordSettlement(lagosTrip(), { from: "ada", to: "ada", amountMinor: 300000 }, newId, now),
    ).toEqual({ ok: false, error: "Choose two different people." });
  });

  it.each([0, -300000, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
    "refuses an amount of %s",
    (amountMinor) => {
      expect(
        recordSettlement(lagosTrip(), { from: "bayo", to: "ada", amountMinor }, newId, now),
      ).toEqual({ ok: false, error: "Enter an amount greater than zero." });
    },
  );

  it("refuses a payer or receiver who is not in the group", () => {
    for (const [from, to] of [
      ["nobody", "ada"],
      ["bayo", "nobody"],
    ] as const) {
      expect(recordSettlement(lagosTrip(), { from, to, amountMinor: 300000 }, newId, now)).toEqual({
        ok: false,
        error: "Choose people in this group.",
      });
    }
  });
});

describe("recordTypedSettlement", () => {
  it("records a typed amount as minor units", () => {
    const typed = recordTypedSettlement(
      lagosTrip(),
      { from: "bayo", to: "ada", amount: "3,000.50" },
      newId,
      now,
    );
    expect(typed).toEqual(
      recordSettlement(lagosTrip(), { from: "bayo", to: "ada", amountMinor: 300050 }, newId, now),
    );
  });

  it.each([
    ["", "Enter an amount."],
    ["0", "Enter an amount greater than zero."],
    ["12.505", "Use at most two decimal places."],
    ["₦500", "Use digits only, such as 9000 or 12.50."],
    ["1000000001", "That amount is too large."],
  ])("refuses %j with amountProblem's message", (amount, error) => {
    expect(
      recordTypedSettlement(lagosTrip(), { from: "bayo", to: "ada", amount }, newId, now),
    ).toEqual({ ok: false, error });
  });

  it("asks for two different people before looking at the amount", () => {
    expect(
      recordTypedSettlement(lagosTrip(), { from: "ada", to: "ada", amount: "" }, newId, now),
    ).toEqual({ ok: false, error: "Choose two different people." });
  });
});

/** Hands out "s1", "s2", … so each recorded payment's id is predictable. */
const counter = () => {
  let n = 0;
  return () => `s${++n}`;
};

const groupOf = (names: string[], expenses: Expense[], settlements?: Settlement[]): Group => ({
  id: "g1",
  name: "Trip",
  currency: "NGN",
  people: names.map((name) => ({ id: name.toLowerCase(), name })),
  expenses,
  ...(settlements ? { settlements } : {}),
});

const spent = (
  id: string,
  amountMinor: number,
  paidBy: string,
  splitBetween: string[],
  shares?: Record<string, number>,
): Expense => ({
  id,
  description: id,
  amountMinor,
  paidBy,
  splitBetween,
  ...(shares ? { shares } : {}),
  createdAt: "2026-12-20T00:00:00.000Z",
});

const allZero = (group: Group) => [...computeBalances(group).values()].every((b) => b === 0);

describe("recordAllSettlements", () => {
  it("[AC-4] records the Lagos trip plan, dated today, so Bayo and Chi have paid Ada", () => {
    const group = lagosTrip();
    const settled = recordAllSettlements(group, counter(), now);
    expect(settled).toEqual({
      ...group,
      settlements: [
        {
          id: "s1",
          from: "bayo",
          to: "ada",
          amountMinor: 300000,
          date: "2026-12-22",
          createdAt: now.toISOString(),
        },
        {
          id: "s2",
          from: "chi",
          to: "ada",
          amountMinor: 300000,
          date: "2026-12-22",
          createdAt: now.toISOString(),
        },
      ],
    });
    expect(allZero(settled)).toBe(true);
    // The input is left as it was.
    expect(group.settlements).toBeUndefined();
  });

  it("[AC-4] brings every balance to 0 in a group of 2", () => {
    const group = groupOf(["Ada", "Bayo"], [spent("e1", 1001, "ada", ["ada", "bayo"])]);
    const settled = recordAllSettlements(group, counter(), now);
    expect(settled.settlements).toHaveLength(1);
    expect(allZero(settled)).toBe(true);
  });

  it("[AC-4] brings every balance to 0 in a group of 3 with an uneven split", () => {
    const group = groupOf(
      ["Ada", "Bayo", "Chi"],
      [
        spent("e1", 1000, "ada", ["ada", "bayo", "chi"]),
        spent("e2", 2500, "bayo", ["ada", "chi"], { ada: 700, chi: 1800 }),
      ],
    );
    const settled = recordAllSettlements(group, counter(), now);
    expect(allZero(settled)).toBe(true);
  });

  it("[AC-4] brings every balance to 0 in a group of 6 with uneven splits", () => {
    const people = ["Ada", "Bayo", "Chi", "Dayo", "Emeka", "Funmi"];
    const ids = people.map((name) => name.toLowerCase());
    const group = groupOf(
      people,
      [
        spent("e1", 100_001, "ada", ids),
        spent("e2", 33_333, "bayo", ["chi", "dayo", "emeka"]),
        spent("e3", 12_000, "funmi", ["ada", "funmi"], { ada: 9_999, funmi: 2_001 }),
        spent("e4", 7, "emeka", ids),
      ],
      [
        {
          id: "s0",
          from: "chi",
          to: "ada",
          amountMinor: 5_000,
          date: "2026-12-21",
          createdAt: "x",
        },
      ],
    );
    const settled = recordAllSettlements(group, counter(), now);
    expect(allZero(settled)).toBe(true);
    // The payment recorded before is kept, first.
    expect(settled.settlements?.[0]?.id).toBe("s0");
    expect(new Set(settled.settlements?.map((s) => s.id)).size).toBe(settled.settlements?.length);
  });

  it("[AC-4] returns a group that is already settled unchanged", () => {
    const settled = recordAllSettlements(lagosTrip(), counter(), now);
    const newId = () => {
      throw new Error("no payment should be recorded");
    };
    expect(recordAllSettlements(settled, newId, now)).toBe(settled);
  });

  it("returns a group with no expenses unchanged", () => {
    const group = lagosTrip({ expenses: [] });
    expect(recordAllSettlements(group, counter(), now)).toBe(group);
  });
});

const payment = (id: string, date: string, createdAt: string): Settlement => ({
  id,
  from: "chi",
  to: "ada",
  amountMinor: 100000,
  date,
  createdAt,
});

describe("removeSettlement", () => {
  const s1 = payment("s1", "2026-12-21", "2026-12-21T09:00:00.000Z");
  const s2 = payment("s2", "2026-12-22", "2026-12-22T09:00:00.000Z");
  const s3 = payment("s3", "2026-12-23", "2026-12-23T09:00:00.000Z");

  it("[AC-4] removes only that payment, leaving the other payments and the expenses untouched", () => {
    const group = lagosTrip({ settlements: [s1, s2, s3] });
    const result = removeSettlement(group, "s2");
    expect(result.settlements).toEqual([s1, s3]);
    expect(result.expenses).toBe(group.expenses);
    expect(result).toEqual({ ...group, settlements: [s1, s3] });
  });

  it("[AC-4] does not change the group passed in", () => {
    const group = lagosTrip({ settlements: [s1, s2] });
    removeSettlement(group, "s1");
    expect(group).toEqual(lagosTrip({ settlements: [s1, s2] }));
  });

  it("[AC-4] leaves an empty list when the last payment is removed", () => {
    expect(removeSettlement(lagosTrip({ settlements: [s1] }), "s1").settlements).toEqual([]);
  });

  it("[AC-4] returns the same group for an id that is not there", () => {
    const group = lagosTrip({ settlements: [s1] });
    expect(removeSettlement(group, "missing")).toBe(group);
  });

  it("[AC-4] returns the same group when it has no payments at all", () => {
    const group = lagosTrip();
    expect(removeSettlement(group, "s1")).toBe(group);
  });
});

describe("sortSettlements", () => {
  it("[AC-4] puts the newest date first", () => {
    const older = payment("older", "2026-12-20", "2026-12-24T09:00:00.000Z");
    const newer = payment("newer", "2026-12-22", "2026-12-21T09:00:00.000Z");
    expect(sortSettlements([older, newer]).map((s) => s.id)).toEqual(["newer", "older"]);
  });

  it("[AC-4] breaks ties on the same date by the one recorded last", () => {
    const first = payment("first", "2026-12-22", "2026-12-22T08:00:00.000Z");
    const second = payment("second", "2026-12-22", "2026-12-22T10:00:00.000Z");
    const third = payment("third", "2026-12-21", "2026-12-21T23:00:00.000Z");
    expect(sortSettlements([first, third, second]).map((s) => s.id)).toEqual([
      "second",
      "first",
      "third",
    ]);
  });

  it("[AC-4] returns a new array and leaves the one passed in as it was", () => {
    const a = payment("a", "2026-12-20", "2026-12-20T09:00:00.000Z");
    const b = payment("b", "2026-12-22", "2026-12-22T09:00:00.000Z");
    const input = [a, b];
    const sorted = sortSettlements(input);
    expect(sorted).not.toBe(input);
    expect(input.map((s) => s.id)).toEqual(["a", "b"]);
  });
});
