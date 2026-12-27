import { describe, expect, it } from "vitest";

import { parseGroupsJson, serializeGroups } from "../storage";
import { filterExpenses } from "../expenses";
import { LARGE_GROUP_EXPENSE_COUNT, largeGroup } from "./largeGroup";

describe("largeGroup", () => {
  it("has twelve people and two hundred expenses", () => {
    const group = largeGroup();
    expect(group.people).toHaveLength(12);
    expect(group.expenses).toHaveLength(LARGE_GROUP_EXPENSE_COUNT);
    expect(LARGE_GROUP_EXPENSE_COUNT).toBe(200);
  });

  it("is the same on every call", () => {
    expect(largeGroup()).toEqual(largeGroup());
  });

  it("survives a backup and restore unchanged", () => {
    const group = largeGroup();
    expect(parseGroupsJson(serializeGroups([group]))).toEqual([group]);
  });

  it("finds exactly one expense by each description", () => {
    const { expenses } = largeGroup();
    for (const expense of expenses) {
      const found = filterExpenses(expenses, {
        query: expense.description,
        category: "all",
        person: "all",
      });
      expect(found.map((match) => match.id)).toEqual([expense.id]);
    }
  });
});
