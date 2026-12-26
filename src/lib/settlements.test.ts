import { describe, expect, it } from "vitest";

import type { Group } from "./groups";
import { recordSettlement } from "./settlements";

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
