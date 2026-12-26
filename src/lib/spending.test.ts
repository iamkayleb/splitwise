import { describe, expect, it } from "vitest";

import { computeBalances } from "./balances";
import type { Expense, Group, Settlement } from "./groups";
import { personExpenses, personSummary, spendingByPerson } from "./spending";
import { groupTotalMinor } from "./totals";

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

/** Checks the two halves add back up to the balances and to the total spent. */
function expectConsistent(group: Group) {
  const spending = spendingByPerson(group);
  const balances = computeBalances(group);

  expect(spending.map((entry) => entry.personId)).toEqual(Array.from(balances.keys()));
  for (const entry of spending) {
    expect(entry.paidMinor - entry.shareMinor).toBe(balances.get(entry.personId));
  }

  const total = groupTotalMinor(group);
  expect(spending.reduce((sum, entry) => sum + entry.paidMinor, 0)).toBe(total);
  expect(spending.reduce((sum, entry) => sum + entry.shareMinor, 0)).toBe(total);
}

describe("spendingByPerson", () => {
  it("[AC-3] Dinner 9000 by Ada for all three and Taxi 3000 by Bayo for Bayo and Chi", () => {
    const group = lagosTrip([
      expense("dinner", 900000, "ada", ["ada", "bayo", "chi"]),
      expense("taxi", 300000, "bayo", ["bayo", "chi"]),
    ]);
    expect(spendingByPerson(group)).toEqual([
      { personId: "ada", paidMinor: 900000, shareMinor: 300000 },
      { personId: "bayo", paidMinor: 300000, shareMinor: 450000 },
      { personId: "chi", paidMinor: 0, shareMinor: 450000 },
    ]);
    expectConsistent(group);
  });

  it("[AC-3] counts each person's exact part for an expense with shares", () => {
    const group = lagosTrip([
      expense("dinner", 900000, "ada", ["ada", "bayo", "chi"]),
      expense("hotel", 1000000, "chi", ["ada", "bayo", "chi"], {
        ada: 500000,
        bayo: 300000,
        chi: 200000,
      }),
    ]);
    expect(spendingByPerson(group)).toEqual([
      { personId: "ada", paidMinor: 900000, shareMinor: 800000 },
      { personId: "bayo", paidMinor: 0, shareMinor: 600000 },
      { personId: "chi", paidMinor: 1000000, shareMinor: 500000 },
    ]);
    expectConsistent(group);
  });

  it("[AC-3] matches the balances when 1000 does not split evenly among 3 people", () => {
    const group = lagosTrip([expense("snacks", 1000, "chi", ["ada", "bayo", "chi"])]);
    expect(spendingByPerson(group)).toEqual([
      { personId: "ada", paidMinor: 0, shareMinor: 334 },
      { personId: "bayo", paidMinor: 0, shareMinor: 333 },
      { personId: "chi", paidMinor: 1000, shareMinor: 333 },
    ]);
    expectConsistent(group);
  });

  it("[AC-3] matches the balances across many mixed expenses and payers", () => {
    const group = lagosTrip(
      [
        expense("a", 1001, "ada", ["ada", "bayo", "chi", "dayo"]),
        expense("b", 777, "bayo", ["chi", "dayo"]),
        expense("c", 50000, "chi", ["ada", "chi"], { ada: 12345, chi: 37655 }),
        expense("d", 1, "dayo", ["ada", "bayo", "chi"]),
        expense("e", 99999, "ada", ["bayo", "dayo"], { bayo: 1, dayo: 99998 }),
      ],
      ["Dayo"],
    );
    expectConsistent(group);
  });

  it("lists every person at 0 and 0, in the group's order, when there are no expenses", () => {
    const group = lagosTrip([]);
    expect(spendingByPerson(group)).toEqual([
      { personId: "ada", paidMinor: 0, shareMinor: 0 },
      { personId: "bayo", paidMinor: 0, shareMinor: 0 },
      { personId: "chi", paidMinor: 0, shareMinor: 0 },
    ]);
    expectConsistent(group);
  });

  it("skips an expense split between nobody, as computeBalances does", () => {
    const group = lagosTrip([expense("x", 900, "ada", [])]);
    expect(spendingByPerson(group)[0]).toEqual({ personId: "ada", paidMinor: 0, shareMinor: 0 });
  });

  it("gives a payer who is not part of an expense no share of it", () => {
    const group = lagosTrip([expense("taxi", 300000, "ada", ["bayo", "chi"])]);
    expect(spendingByPerson(group)[0]).toEqual({
      personId: "ada",
      paidMinor: 300000,
      shareMinor: 0,
    });
    expectConsistent(group);
  });

  it("keeps an entry, after the group's people, for an id no longer in the group", () => {
    const group = lagosTrip([expense("x", 900, "ada", ["ada", "gone"])]);
    expect(spendingByPerson(group).at(-1)).toEqual({
      personId: "gone",
      paidMinor: 0,
      shareMinor: 450,
    });
    expectConsistent(group);
  });

  it("keeps an entry for a payer no longer in the group", () => {
    const group = lagosTrip([expense("x", 900, "gone", ["ada", "bayo", "chi"])]);
    expect(spendingByPerson(group).at(-1)).toEqual({
      personId: "gone",
      paidMinor: 900,
      shareMinor: 0,
    });
    expectConsistent(group);
  });
});

function payment(id: string, from: string, to: string, amountMinor: number): Settlement {
  return { id, from, to, amountMinor, date: "2026-12-21", createdAt: "2026-12-21T00:00:00.000Z" };
}

/** Checks every person's summary adds back up to their balance from `computeBalances`. */
function expectSummariesAddUp(group: Group) {
  const balances = computeBalances(group);
  for (const person of group.people) {
    const summary = personSummary(group, person.id);
    expect(summary).not.toBeNull();
    const { paidMinor, shareMinor, sentMinor, receivedMinor, balanceMinor } = summary!;
    expect(balanceMinor).toBe(balances.get(person.id));
    expect(paidMinor - shareMinor + sentMinor - receivedMinor).toBe(balanceMinor);
  }
}

describe("personSummary", () => {
  const dinnerAndTaxi = () => [
    expense("dinner", 900000, "ada", ["ada", "bayo", "chi"]),
    expense("taxi", 300000, "bayo", ["bayo", "chi"]),
  ];

  it("[AC-4] gives Chi's paid, share and balance with no payments recorded", () => {
    const group = lagosTrip(dinnerAndTaxi());
    expect(personSummary(group, "chi")).toEqual({
      paidMinor: 0,
      shareMinor: 450000,
      sentMinor: 0,
      receivedMinor: 0,
      balanceMinor: -450000,
    });
    expectSummariesAddUp(group);
  });

  it("[AC-4] counts a recorded payment as sent by the payer and received by the payee", () => {
    const group: Group = {
      ...lagosTrip(dinnerAndTaxi()),
      settlements: [payment("p1", "chi", "ada", 450000)],
    };
    expect(personSummary(group, "chi")).toEqual({
      paidMinor: 0,
      shareMinor: 450000,
      sentMinor: 450000,
      receivedMinor: 0,
      balanceMinor: 0,
    });
    expect(personSummary(group, "ada")).toEqual({
      paidMinor: 900000,
      shareMinor: 300000,
      sentMinor: 0,
      receivedMinor: 450000,
      balanceMinor: 150000,
    });
    expectSummariesAddUp(group);
  });

  it("[AC-4] adds up for every person across mixed expenses and payments both ways", () => {
    const expenses = [
      expense("a", 1001, "ada", ["ada", "bayo", "chi", "dayo"]),
      expense("b", 777, "bayo", ["chi", "dayo"]),
      expense("c", 50000, "chi", ["ada", "chi"], { ada: 12345, chi: 37655 }),
      expense("d", 1, "dayo", ["ada", "bayo", "chi"]),
    ];
    expectSummariesAddUp(lagosTrip(expenses, ["Dayo"]));
    expectSummariesAddUp({
      ...lagosTrip(expenses, ["Dayo"]),
      settlements: [
        payment("p1", "bayo", "ada", 300),
        payment("p2", "ada", "bayo", 120),
        payment("p3", "dayo", "chi", 9999),
        payment("p4", "dayo", "chi", 1),
      ],
    });
  });

  it("[AC-4] treats a group saved before payments existed the same as one with none", () => {
    const group = lagosTrip(dinnerAndTaxi());
    expect(personSummary({ ...group, settlements: [] }, "bayo")).toEqual(
      personSummary(group, "bayo"),
    );
  });

  it("[AC-4] gives null for an id no one in the group has", () => {
    expect(personSummary(lagosTrip(dinnerAndTaxi()), "nobody")).toBeNull();
  });

  it("gives null for an id an expense still names after the person was removed", () => {
    expect(
      personSummary(lagosTrip([expense("x", 900, "ada", ["ada", "gone"])]), "gone"),
    ).toBeNull();
  });

  it("gives zeroes for a person in no expense or payment", () => {
    expect(personSummary(lagosTrip([], ["Dayo"]), "dayo")).toEqual({
      paidMinor: 0,
      shareMinor: 0,
      sentMinor: 0,
      receivedMinor: 0,
      balanceMinor: 0,
    });
  });
});

describe("personExpenses", () => {
  const at = (e: Expense, createdAt: string): Expense => ({ ...e, createdAt });

  it("lists Chi's expenses newest first, each with Chi's share", () => {
    const group = lagosTrip([
      at(expense("dinner", 900000, "ada", ["ada", "bayo", "chi"]), "2026-12-20T00:00:00.000Z"),
      at(expense("taxi", 300000, "bayo", ["bayo", "chi"]), "2026-12-20T00:01:00.000Z"),
    ]);
    expect(
      personExpenses(group, "chi").map(({ expense, paidMinor, shareMinor }) => [
        expense.id,
        paidMinor,
        shareMinor,
      ]),
    ).toEqual([
      ["taxi", 0, 150000],
      ["dinner", 0, 300000],
    ]);
  });

  it("leaves out expenses the person neither paid for nor shared", () => {
    const group = lagosTrip([expense("taxi", 300000, "bayo", ["bayo", "chi"])]);
    expect(personExpenses(group, "ada")).toEqual([]);
  });

  it("lists an expense the person paid for outside the split, with a share of 0", () => {
    const group = lagosTrip([expense("taxi", 300000, "ada", ["bayo", "chi"])]);
    expect(personExpenses(group, "ada")).toEqual([
      { expense: group.expenses[0], paidMinor: 300000, shareMinor: 0 },
    ]);
  });

  it("uses exact shares and leaves out an expense split between nobody", () => {
    const group = lagosTrip([
      expense("x", 900, "ada", []),
      expense("c", 50000, "chi", ["ada", "chi"], { ada: 12345, chi: 37655 }),
    ]);
    expect(personExpenses(group, "ada").map((entry) => entry.shareMinor)).toEqual([12345]);
  });

  it("adds up to the person's paid and share totals", () => {
    const group = lagosTrip(
      [
        expense("a", 1001, "ada", ["ada", "bayo", "chi", "dayo"]),
        expense("b", 777, "bayo", ["chi", "dayo"]),
        expense("c", 50000, "chi", ["ada", "chi"], { ada: 12345, chi: 37655 }),
        expense("d", 1, "dayo", ["ada", "bayo", "chi"]),
      ],
      ["Dayo"],
    );
    for (const person of group.people) {
      const listed = personExpenses(group, person.id);
      const summary = personSummary(group, person.id)!;
      expect(listed.reduce((sum, entry) => sum + entry.paidMinor, 0)).toBe(summary.paidMinor);
      expect(listed.reduce((sum, entry) => sum + entry.shareMinor, 0)).toBe(summary.shareMinor);
    }
  });
});
