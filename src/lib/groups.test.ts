import { describe, expect, it, vi } from "vitest";

import { computeBalances } from "./balances";
import {
  addPerson,
  createGroup,
  exampleGroup,
  isInAnExpense,
  MIN_PEOPLE,
  peopleCount,
  removeGroup,
  removePerson,
  renameGroup,
  renamePerson,
  type Group,
  type GroupDraft,
} from "./groups";

function counter() {
  let n = 0;
  return () => `id-${++n}`;
}

const draft = (over: Partial<GroupDraft> = {}): GroupDraft => ({
  name: "Lagos trip",
  currency: "NGN",
  people: ["Ada", "Bayo", "Chi"],
  ...over,
});

describe("createGroup", () => {
  it("builds a group with an id for the group and for each person", () => {
    expect(createGroup(draft(), counter())).toEqual({
      ok: true,
      group: {
        id: "id-1",
        name: "Lagos trip",
        currency: "NGN",
        people: [
          { id: "id-2", name: "Ada" },
          { id: "id-3", name: "Bayo" },
          { id: "id-4", name: "Chi" },
        ],
        expenses: [],
      },
    });
  });

  it("trims names and ignores blank person fields", () => {
    const result = createGroup(
      draft({ name: "  Flat  ", people: [" Ada ", "", "   ", "Bayo"] }),
      counter(),
    );
    expect(result.ok && result.group.name).toBe("Flat");
    expect(result.ok && result.group.people.map((p) => p.name)).toEqual(["Ada", "Bayo"]);
  });

  it("refuses a blank group name", () => {
    expect(createGroup(draft({ name: "   " }), counter())).toEqual({
      ok: false,
      errors: { name: "Give the group a name." },
    });
  });

  it("refuses fewer than two people", () => {
    const result = createGroup(draft({ people: ["Ada", "", ""] }), counter());
    expect(result).toEqual({
      ok: false,
      errors: { people: "Name at least 2 people. You have named 1." },
    });
  });

  it("refuses two people with the same name, ignoring case and spaces", () => {
    const result = createGroup(draft({ people: ["Ada", "Bayo", "  ada "] }), counter());
    expect(result).toEqual({
      ok: false,
      errors: { people: '"Ada" is named twice. Give each person a different name.' },
    });
  });

  it("reports every field that needs fixing at once", () => {
    const result = createGroup(draft({ name: "", people: [] }), counter());
    expect(result.ok).toBe(false);
    expect(!result.ok && Object.keys(result.errors).sort()).toEqual(["name", "people"]);
  });
});

describe("peopleCount", () => {
  it("counts people in words", () => {
    expect(peopleCount(1)).toBe("1 person");
    expect(peopleCount(3)).toBe("3 people");
  });
});

describe("removeGroup", () => {
  const group = (id: string, name: string): Group => ({
    id,
    name,
    currency: "NGN",
    people: [
      { id: `${id}-p1`, name: "Ada" },
      { id: `${id}-p2`, name: "Bayo" },
    ],
    expenses: [],
  });

  const lagos = group("g1", "Lagos trip");
  const lunch = group("g2", "Office lunch");
  const flat = group("g3", "Flat");

  it("[AC-4] removes exactly the named group and keeps the others in order", () => {
    expect(removeGroup([lagos, lunch, flat], "g2")).toEqual([lagos, flat]);
    expect(removeGroup([lagos, lunch, flat], "g1")).toEqual([lunch, flat]);
    expect(removeGroup([lagos], "g1")).toEqual([]);
  });

  it("[AC-4] does not change the list passed in", () => {
    const groups = [lagos, lunch, flat];
    const before = structuredClone(groups);
    const result = removeGroup(groups, "g2");
    expect(result).not.toBe(groups);
    expect(groups).toEqual(before);
    expect(groups).toHaveLength(3);
  });

  it("[AC-4] returns an equal list for an unknown id", () => {
    const groups = [lagos, lunch];
    const result = removeGroup(groups, "missing");
    expect(result).toEqual(groups);
    expect(result).not.toBe(groups);
  });
});

describe("renameGroup", () => {
  const sampleGroup = (): Group => ({
    id: "g1",
    name: "Lagos trip",
    currency: "NGN",
    people: [
      { id: "p1", name: "Ada" },
      { id: "p2", name: "Bayo" },
    ],
    expenses: [
      {
        id: "e1",
        description: "Dinner",
        amountMinor: 900000,
        paidBy: "p1",
        splitBetween: ["p1", "p2"],
        createdAt: "2026-12-20T00:00:00.000Z",
      },
    ],
  });

  it("[AC-4] trims surrounding spaces and returns a new group with the updated name", () => {
    const group = sampleGroup();
    const result = renameGroup(group, "  Lagos trip 2027  ");
    expect(result).toEqual({
      ok: true,
      group: { ...group, name: "Lagos trip 2027" },
    });
  });

  it.each(["", "   ", "\t\n"])(
    '[AC-4] refuses a blank or all-space name (%j) with "Give the group a name."',
    (blank) => {
      const group = sampleGroup();
      expect(renameGroup(group, blank)).toEqual({
        ok: false,
        error: "Give the group a name.",
      });
    },
  );

  it("[AC-4] leaves the input group unchanged", () => {
    const group = sampleGroup();
    const snapshot = structuredClone(group);

    const okResult = renameGroup(group, "New name");
    expect(okResult.ok).toBe(true);
    expect(group).toEqual(snapshot);

    const errResult = renameGroup(group, "   ");
    expect(errResult.ok).toBe(false);
    expect(group).toEqual(snapshot);
  });
});

describe("renamePerson", () => {
  const sampleGroup = (): Group => ({
    id: "g1",
    name: "Lagos trip",
    currency: "NGN",
    people: [
      { id: "p1", name: "Ada" },
      { id: "p2", name: "Bayo" },
      { id: "p3", name: "Chi" },
    ],
    expenses: [
      {
        id: "e1",
        description: "Dinner",
        amountMinor: 900000,
        paidBy: "p1",
        splitBetween: ["p1", "p2", "p3"],
        createdAt: "2026-12-20T00:00:00.000Z",
      },
    ],
  });

  it("[AC-4] trims the name, keeps the person's id and position, and leaves expenses unchanged", () => {
    const group = sampleGroup();
    const result = renamePerson(group, "p1", "  Adaeze  ");
    expect(result).toEqual({
      ok: true,
      group: {
        ...group,
        people: [
          { id: "p1", name: "Adaeze" },
          { id: "p2", name: "Bayo" },
          { id: "p3", name: "Chi" },
        ],
      },
    });
    expect(result.ok && result.group.expenses).toEqual(group.expenses);
  });

  it.each(["", "   ", "\t\n"])(
    '[AC-4] refuses a blank or all-space name (%j) with "Give this person a name."',
    (blank) => {
      expect(renamePerson(sampleGroup(), "p1", blank)).toEqual({
        ok: false,
        error: "Give this person a name.",
      });
    },
  );

  it.each(["Ada", "ada", "  ADA  "])(
    "[AC-4] refuses a name another person has, ignoring case and spaces (%j)",
    (clashing) => {
      expect(renamePerson(sampleGroup(), "p2", clashing)).toEqual({
        ok: false,
        error: '"Ada" is already in this group. Give each person a different name.',
      });
    },
  );

  it("[AC-4] allows a person to keep their own name or change only its case", () => {
    const same = renamePerson(sampleGroup(), "p1", "Ada");
    expect(same.ok && same.group.people[0]).toEqual({ id: "p1", name: "Ada" });

    const recased = renamePerson(sampleGroup(), "p1", "ADA");
    expect(recased.ok && recased.group.people[0]).toEqual({ id: "p1", name: "ADA" });
  });

  it("refuses an id that is not in the group", () => {
    const result = renamePerson(sampleGroup(), "nobody", "Dayo");
    expect(result.ok).toBe(false);
  });

  it("[AC-4] leaves the input group unchanged", () => {
    const group = sampleGroup();
    const snapshot = structuredClone(group);

    expect(renamePerson(group, "p1", "Adaeze").ok).toBe(true);
    expect(group).toEqual(snapshot);

    expect(renamePerson(group, "p2", "ada").ok).toBe(false);
    expect(group).toEqual(snapshot);

    expect(renamePerson(group, "p3", "   ").ok).toBe(false);
    expect(group).toEqual(snapshot);
  });
});

describe("addPerson", () => {
  const sampleGroup = (): Group => ({
    id: "g1",
    name: "Lagos trip",
    currency: "NGN",
    people: [
      { id: "p1", name: "Ada" },
      { id: "p2", name: "Bayo" },
    ],
    expenses: [
      {
        id: "e1",
        description: "Dinner",
        amountMinor: 900000,
        paidBy: "p1",
        splitBetween: ["p1", "p2"],
        createdAt: "2026-12-20T00:00:00.000Z",
      },
    ],
  });

  it("[AC-4] trims the name and appends the person last with a fresh id, leaving expenses unchanged", () => {
    const group = sampleGroup();
    const result = addPerson(group, "  Chi  ", counter());
    expect(result).toEqual({
      ok: true,
      group: {
        ...group,
        people: [
          { id: "p1", name: "Ada" },
          { id: "p2", name: "Bayo" },
          { id: "id-1", name: "Chi" },
        ],
      },
    });
    expect(result.ok && result.group.expenses).toEqual(group.expenses);
  });

  it("[AC-4] gives each added person an id from newId that no one else in the group has", () => {
    const newId = counter();
    const first = addPerson(sampleGroup(), "Chi", newId);
    if (!first.ok) throw new Error(first.error);
    const second = addPerson(first.group, "Dayo", newId);
    if (!second.ok) throw new Error(second.error);

    const ids = second.group.people.map((person) => person.id);
    expect(ids).toEqual(["p1", "p2", "id-1", "id-2"]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(["", "   ", "\t\n"])(
    '[AC-4] refuses a blank or all-space name (%j) with "Give this person a name."',
    (blank) => {
      const newId = vi.fn(counter());
      expect(addPerson(sampleGroup(), blank, newId)).toEqual({
        ok: false,
        error: "Give this person a name.",
      });
      expect(newId).not.toHaveBeenCalled();
    },
  );

  it.each(["Bayo", "bayo", "  BAYO  "])(
    "[AC-4] refuses a name someone in the group has, ignoring case and spaces (%j)",
    (clashing) => {
      expect(addPerson(sampleGroup(), clashing, counter())).toEqual({
        ok: false,
        error: '"Bayo" is already in this group. Give each person a different name.',
      });
    },
  );

  it("[AC-4] leaves the input group unchanged", () => {
    const group = sampleGroup();
    const snapshot = structuredClone(group);

    expect(addPerson(group, "Chi", counter()).ok).toBe(true);
    expect(group).toEqual(snapshot);

    expect(addPerson(group, "bayo", counter()).ok).toBe(false);
    expect(group).toEqual(snapshot);

    expect(addPerson(group, "   ", counter()).ok).toBe(false);
    expect(group).toEqual(snapshot);
  });
});

describe("removePerson", () => {
  // Ada paid for Dinner, Bayo shares it, Chi and Dayo are in no expense.
  const sampleGroup = (): Group => ({
    id: "g1",
    name: "Lagos trip",
    currency: "NGN",
    people: [
      { id: "p1", name: "Ada" },
      { id: "p2", name: "Bayo" },
      { id: "p3", name: "Chi" },
      { id: "p4", name: "Dayo" },
    ],
    expenses: [
      {
        id: "e1",
        description: "Dinner",
        amountMinor: 900000,
        paidBy: "p1",
        splitBetween: ["p2"],
        createdAt: "2026-12-20T00:00:00.000Z",
      },
    ],
  });

  const twoPeople = (): Group => ({
    id: "g2",
    name: "Office lunch",
    currency: "NGN",
    people: [
      { id: "p1", name: "Ada" },
      { id: "p2", name: "Bayo" },
    ],
    expenses: [],
  });

  it("[AC-4] removes only that person, keeping everyone else in order and the expenses unchanged", () => {
    const group = sampleGroup();
    expect(removePerson(group, "p3")).toEqual({
      ok: true,
      group: {
        ...group,
        people: [
          { id: "p1", name: "Ada" },
          { id: "p2", name: "Bayo" },
          { id: "p4", name: "Dayo" },
        ],
      },
    });
  });

  it("[AC-4] refuses someone who paid for an expense, naming them", () => {
    expect(removePerson(sampleGroup(), "p1")).toEqual({
      ok: false,
      error: "Ada is in an expense, so they can't be removed.",
    });
  });

  it("[AC-4] refuses someone who shares an expense without having paid for it", () => {
    expect(removePerson(sampleGroup(), "p2")).toEqual({
      ok: false,
      error: "Bayo is in an expense, so they can't be removed.",
    });
  });

  it("[AC-4] refuses someone in any expense, not only the first", () => {
    const group = sampleGroup();
    group.expenses.push({
      id: "e2",
      description: "Taxi",
      amountMinor: 300000,
      paidBy: "p2",
      splitBetween: ["p2", "p4"],
      createdAt: "2026-12-21T00:00:00.000Z",
    });
    expect(removePerson(group, "p4")).toEqual({
      ok: false,
      error: "Dayo is in an expense, so they can't be removed.",
    });
    expect(removePerson(group, "p3").ok).toBe(true);
  });

  it("refuses someone who made or received a recorded payment, naming them", () => {
    const group: Group = {
      ...sampleGroup(),
      people: [...sampleGroup().people, { id: "p5", name: "Eze" }],
      settlements: [
        {
          id: "s1",
          from: "p3",
          to: "p4",
          amountMinor: 100000,
          date: "2026-12-22",
          createdAt: "2026-12-22T00:00:00.000Z",
        },
      ],
    };
    expect(removePerson(group, "p3")).toEqual({
      ok: false,
      error: "Chi has a recorded payment, so they can't be removed.",
    });
    expect(removePerson(group, "p4")).toEqual({
      ok: false,
      error: "Dayo has a recorded payment, so they can't be removed.",
    });
    expect(removePerson(group, "p5").ok).toBe(true);
  });

  it(`[AC-4] refuses to leave fewer than MIN_PEOPLE (${MIN_PEOPLE}) people`, () => {
    for (const personId of ["p1", "p2"]) {
      expect(removePerson(twoPeople(), personId)).toEqual({
        ok: false,
        error: "A group needs at least 2 people.",
      });
    }
  });

  it("[AC-4] allows removing down to exactly MIN_PEOPLE people", () => {
    const three = twoPeople();
    three.people.push({ id: "p3", name: "Chi" });
    const result = removePerson(three, "p3");
    expect(result.ok && result.group.people).toHaveLength(MIN_PEOPLE);
  });

  it("refuses an id that is not in the group", () => {
    expect(removePerson(sampleGroup(), "nobody")).toEqual({
      ok: false,
      error: "This person is no longer in this group. Go back to the group.",
    });
  });

  it("[AC-4] leaves the input group unchanged", () => {
    const group = sampleGroup();
    const snapshot = structuredClone(group);

    const removed = removePerson(group, "p3");
    expect(removed.ok).toBe(true);
    expect(removed.ok && removed.group).not.toBe(group);
    expect(group).toEqual(snapshot);

    expect(removePerson(group, "p1").ok).toBe(false);
    expect(group).toEqual(snapshot);

    const pair = twoPeople();
    const pairSnapshot = structuredClone(pair);
    expect(removePerson(pair, "p1").ok).toBe(false);
    expect(pair).toEqual(pairSnapshot);
  });
});

describe("isInAnExpense", () => {
  it("is true for whoever paid or shares an expense, and false for anyone else", () => {
    const group: Group = {
      id: "g1",
      name: "Lagos trip",
      currency: "NGN",
      people: [
        { id: "p1", name: "Ada" },
        { id: "p2", name: "Bayo" },
        { id: "p3", name: "Chi" },
      ],
      expenses: [
        {
          id: "e1",
          description: "Dinner",
          amountMinor: 900000,
          paidBy: "p1",
          splitBetween: ["p2"],
          createdAt: "2026-12-20T00:00:00.000Z",
        },
      ],
    };
    expect(isInAnExpense(group, "p1")).toBe(true);
    expect(isInAnExpense(group, "p2")).toBe(true);
    expect(isInAnExpense(group, "p3")).toBe(false);
  });
});

describe("exampleGroup", () => {
  const example = () => exampleGroup(counter(), "2026-12-27", () => "2026-12-27T09:00:00.000Z");

  it("[AC-3] is Example trip in naira with Ada, Bayo and Chi", () => {
    const group = example();
    expect(group.id).toBe("id-1");
    expect(group.name).toBe("Example trip");
    expect(group.currency).toBe("NGN");
    expect(group.people).toEqual([
      { id: "id-2", name: "Ada" },
      { id: "id-3", name: "Bayo" },
      { id: "id-4", name: "Chi" },
    ]);
  });

  it("[AC-3] has Dinner, Taxi and Groceries in minor units, paid and shared as described", () => {
    expect(example().expenses).toEqual([
      {
        id: "id-5",
        description: "Dinner",
        amountMinor: 900000,
        paidBy: "id-2",
        splitBetween: ["id-2", "id-3", "id-4"],
        date: "2026-12-27",
        category: "Food and drink",
        createdAt: "2026-12-27T09:00:00.000Z",
      },
      {
        id: "id-6",
        description: "Taxi",
        amountMinor: 300000,
        paidBy: "id-3",
        splitBetween: ["id-2", "id-3"],
        date: "2026-12-27",
        category: "Transport",
        createdAt: "2026-12-27T09:00:00.000Z",
      },
      {
        id: "id-7",
        description: "Groceries",
        amountMinor: 450000,
        paidBy: "id-4",
        splitBetween: ["id-2", "id-3", "id-4"],
        date: "2026-12-27",
        category: "Groceries",
        createdAt: "2026-12-27T09:00:00.000Z",
      },
    ]);
  });

  it("[AC-3] has balances that sum to zero: Bayo owes Ada ₦3,000 and Chi is even", () => {
    const balances = computeBalances(example());
    expect([...balances.values()].reduce((sum, minor) => sum + minor, 0)).toBe(0);
    expect(Object.fromEntries(balances)).toEqual({ "id-2": 300000, "id-3": -300000, "id-4": 0 });
  });

  it("dates every expense today and has no payments yet", () => {
    const group = exampleGroup(counter(), "2027-01-05");
    expect(group.expenses.map((expense) => expense.date)).toEqual([
      "2027-01-05",
      "2027-01-05",
      "2027-01-05",
    ]);
    expect(group.settlements).toBeUndefined();
  });

  it("refuses a day that is not a calendar date, as the expense form would", () => {
    expect(() => exampleGroup(counter(), "2026-02-30")).toThrow(/Dinner/);
  });
});
