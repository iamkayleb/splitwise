import { describe, expect, it } from "vitest";

import { createGroup, peopleCount, removeGroup, type Group, type GroupDraft } from "./groups";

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
