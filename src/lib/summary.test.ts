import { describe, expect, it } from "vitest";

import type { Expense, Group } from "./groups";
import { groupSummary } from "./summary";

function expense(id: string, amountMinor: number, paidBy: string, splitBetween: string[]): Expense {
  return {
    id,
    description: id,
    amountMinor,
    paidBy,
    splitBetween,
    createdAt: "2026-12-20T00:00:00.000Z",
  };
}

function lagosTrip(expenses: Expense[]): Group {
  return {
    id: "g1",
    name: "Lagos trip",
    currency: "NGN",
    people: [
      { id: "ada", name: "Ada" },
      { id: "bayo", name: "Bayo" },
      { id: "chi", name: "Chi" },
    ],
    expenses,
  };
}

describe("groupSummary", () => {
  it("[AC-4] gives the exact summary for Dinner 9000 paid by Ada for all three", () => {
    const summary = groupSummary(
      lagosTrip([expense("dinner", 900000, "ada", ["ada", "bayo", "chi"])]),
    );

    expect(summary).toBe(
      [
        "Lagos trip (NGN)",
        "Total spent: ₦9,000.00",
        "",
        "To settle up:",
        "- Bayo pays Ada ₦3,000.00",
        "- Chi pays Ada ₦3,000.00",
      ].join("\n"),
    );
    expect(summary).not.toMatch(/\r|[ \t]\n|\s$/);
  });

  it("[AC-5] ends with 'Everyone is settled up.' when every balance is zero", () => {
    const summary = groupSummary(
      lagosTrip([
        expense("taxi", 300000, "ada", ["bayo"]),
        expense("lunch", 300000, "bayo", ["ada"]),
      ]),
    );

    expect(summary).toBe(
      ["Lagos trip (NGN)", "Total spent: ₦6,000.00", "", "Everyone is settled up."].join("\n"),
    );
    expect(summary).not.toContain("To settle up");
  });

  it("totals every expense, including ones that leave balances at zero", () => {
    const summary = groupSummary(
      lagosTrip([
        expense("dinner", 900000, "ada", ["ada", "bayo", "chi"]),
        expense("snacks", 1, "chi", ["chi"]),
      ]),
    );

    expect(summary.split("\n")[1]).toBe("Total spent: ₦9,000.01");
  });
});
