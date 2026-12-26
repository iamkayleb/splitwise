import { describe, expect, it } from "vitest";

import type { Group, Settlement } from "./groups";
import { recordSettlement, removeSettlement, sortSettlements } from "./settlements";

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
