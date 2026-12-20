import { describe, expect, it } from "vitest";

import { createGroup, peopleCount, type GroupDraft } from "./groups";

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
