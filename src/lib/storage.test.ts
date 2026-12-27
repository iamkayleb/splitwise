// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ExpenseDraft } from "./expenses";
import type { Group } from "./groups";
import {
  clearAllData,
  clearDraft,
  DRAFT_KEY_PREFIX,
  LAST_GROUP_KEY,
  loadDraft,
  loadGroups,
  loadLastGroupId,
  parseGroupsJson,
  saveDraft,
  saveGroups,
  saveLastGroupId,
  serializeGroups,
  STORAGE_KEY,
} from "./storage";

const lagos: Group = {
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
};

const flat: Group = {
  id: "g2",
  name: "Flat",
  currency: "GBP",
  people: [
    { id: "p4", name: "Dee" },
    { id: "p5", name: "Eze" },
  ],
  expenses: [],
};

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("storage", () => {
  it("[AC-5] loads saved groups back equal", () => {
    saveGroups([lagos, flat]);
    expect(loadGroups()).toEqual([lagos, flat]);
  });

  it('[AC-5] writes { "version": 1, "groups": [...] } under the key "fairshare"', () => {
    saveGroups([lagos]);
    const raw = localStorage.getItem(STORAGE_KEY);
    expect(STORAGE_KEY).toBe("fairshare");
    expect(JSON.parse(raw ?? "null")).toEqual({ version: 1, groups: [lagos] });
  });

  it("[AC-5] loads a missing key as an empty list", () => {
    expect(loadGroups()).toEqual([]);
  });

  it("[AC-5] loads invalid JSON as an empty list without throwing", () => {
    localStorage.setItem(STORAGE_KEY, "{not json");
    expect(() => loadGroups()).not.toThrow();
    expect(loadGroups()).toEqual([]);
  });

  it.each([0, 2, "1", null, undefined])(
    "[AC-5] loads a stored version of %j as an empty list",
    (version) => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ version, groups: [lagos] }));
      expect(loadGroups()).toEqual([]);
    },
  );

  it("loads data of the wrong shape as an empty list", () => {
    for (const value of ["[]", "null", "42", '{"version":1}', '{"version":1,"groups":{}}']) {
      localStorage.setItem(STORAGE_KEY, value);
      expect(loadGroups(), value).toEqual([]);
    }
  });

  it("loads a stored group without expenses with an empty expense list", () => {
    const legacy = {
      id: "g1",
      name: "Lagos trip",
      currency: "NGN",
      people: lagos.people,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, groups: [legacy] }));
    expect(loadGroups()).toEqual([{ ...legacy, expenses: [] }]);
  });

  it("drops a stored group that is not the shape this version writes", () => {
    const broken = { ...lagos, id: "g3", currency: "JPY" };
    const noPeople = { id: "g4", name: "x", currency: "USD" };
    const badExpenses = { ...flat, id: "g5", expenses: [{ id: "bad" }] };
    const emptySplit = {
      ...flat,
      id: "g6",
      expenses: [
        {
          id: "e2",
          description: "Tea",
          amountMinor: 100,
          paidBy: "p4",
          splitBetween: [],
          createdAt: "2026-12-20T00:00:00.000Z",
        },
      ],
    };
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        groups: [lagos, broken, noPeople, badExpenses, emptySplit, flat],
      }),
    );
    expect(loadGroups()).toEqual([lagos, flat]);
  });

  it("loads a group saved without settlements, as every earlier one was, unchanged", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, groups: [lagos, flat] }));
    const groups = loadGroups();
    expect(groups).toEqual([lagos, flat]);
    expect("settlements" in (groups[0] ?? {})).toBe(false);
  });

  it("loads a group with recorded payments back equal", () => {
    const settled: Group = {
      ...lagos,
      settlements: [
        {
          id: "s1",
          from: "p2",
          to: "p1",
          amountMinor: 300000,
          date: "2026-12-22",
          createdAt: "2026-12-22T10:00:00.000Z",
        },
      ],
    };
    saveGroups([settled]);
    expect(loadGroups()).toEqual([settled]);
  });

  it("drops a stored group whose recorded payments are not well formed", () => {
    const payment = {
      id: "s1",
      from: "p4",
      to: "p5",
      amountMinor: 100,
      date: "2026-12-22",
      createdAt: "2026-12-22T10:00:00.000Z",
    };
    const bad = [
      "not a list",
      [{ id: "s1" }],
      [{ ...payment, to: "p4" }],
      [{ ...payment, amountMinor: 0 }],
      [{ ...payment, amountMinor: -100 }],
      [{ ...payment, amountMinor: 1.5 }],
      [{ ...payment, amountMinor: "100" }],
      [{ ...payment, date: "2026-02-30" }],
      [{ ...payment, date: undefined }],
    ].map((settlements, index) => ({ ...flat, id: `bad-${index}`, settlements }));
    const good = { ...flat, settlements: [payment] };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, groups: [...bad, good] }));
    expect(loadGroups()).toEqual([good]);
  });

  it("loads an expense saved without shares, as every earlier one was, unchanged", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, groups: [lagos] }));
    const [group] = loadGroups();
    expect(group?.expenses).toEqual(lagos.expenses);
    expect("shares" in (group?.expenses[0] ?? {})).toBe(false);
  });

  it("loads an expense saved without a date, as every earlier one was, unchanged", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, groups: [lagos] }));
    const [group] = loadGroups();
    expect(group?.expenses).toEqual(lagos.expenses);
    expect("date" in (group?.expenses[0] ?? {})).toBe(false);
  });

  it("loads an expense with a date back equal", () => {
    const dated: Group = {
      ...lagos,
      expenses: [{ ...lagos.expenses[0]!, date: "2026-12-22" }],
    };
    saveGroups([dated]);
    expect(loadGroups()).toEqual([dated]);
  });

  it("loads an expense saved without a category, as every earlier one was, unchanged", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, groups: [lagos] }));
    const [group] = loadGroups();
    expect(group?.expenses).toEqual(lagos.expenses);
    expect("category" in (group?.expenses[0] ?? {})).toBe(false);
  });

  it("loads an expense with a category back equal", () => {
    const categorized: Group = {
      ...lagos,
      expenses: [{ ...lagos.expenses[0]!, category: "Transport" }],
    };
    saveGroups([categorized]);
    expect(loadGroups()).toEqual([categorized]);
  });

  it.each([
    ["not on the list", "Fuel"],
    ["in the wrong case", "transport"],
    ["padded with spaces", " Transport "],
    ["an empty string", ""],
    ["a number", 1],
  ])("[AC-3] drops a stored group whose expense has a category that is %s", (_, category) => {
    const group = { ...flat, expenses: [{ ...lagos.expenses[0]!, paidBy: "p4", category }] };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, groups: [group, lagos] }));
    expect(loadGroups()).toEqual([lagos]);
  });

  it("loads an expense saved without a note, as every earlier one was, unchanged", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, groups: [lagos] }));
    const [group] = loadGroups();
    expect(group?.expenses).toEqual(lagos.expenses);
    expect("note" in (group?.expenses[0] ?? {})).toBe(false);
  });

  it.each([
    ["a short note", "Includes Bayo's birthday cake"],
    ["a note of exactly 200 characters", "x".repeat(200)],
  ])("loads an expense with %s back equal", (_, note) => {
    const noted: Group = { ...lagos, expenses: [{ ...lagos.expenses[0]!, note }] };
    saveGroups([noted]);
    expect(loadGroups()).toEqual([noted]);
  });

  it.each([
    ["longer than 200 characters", "x".repeat(201)],
    ["a number", 1],
    ["null", null],
  ])("drops a stored group whose expense has a note that is %s", (_, note) => {
    const group = { ...flat, expenses: [{ ...lagos.expenses[0]!, paidBy: "p4", note }] };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, groups: [group, lagos] }));
    expect(loadGroups()).toEqual([lagos]);
  });

  it.each([
    ["an impossible day", "2026-02-30"],
    ["an impossible month", "2026-13-01"],
    ["a moment rather than a day", "2026-12-22T10:00:00.000Z"],
    ["an empty string", ""],
    ["a number", 20261222],
  ])("drops a stored group whose expense has a date that is %s", (_, date) => {
    const group = { ...flat, expenses: [{ ...lagos.expenses[0]!, paidBy: "p4", date }] };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, groups: [group, lagos] }));
    expect(loadGroups()).toEqual([lagos]);
  });

  it("loads an expense with valid shares back equal", () => {
    const exact: Group = {
      ...flat,
      expenses: [
        {
          id: "e3",
          description: "Dinner",
          amountMinor: 900000,
          paidBy: "p4",
          splitBetween: ["p4", "p5"],
          shares: { p4: 900000, p5: 0 },
          createdAt: "2026-12-20T00:00:00.000Z",
        },
      ],
    };
    saveGroups([exact]);
    expect(loadGroups()).toEqual([exact]);
  });

  it.each([
    ["not an object", [600000, 300000]],
    ["a part that does not add up", { p4: 600000, p5: 200000 }],
    ["a missing person", { p4: 900000 }],
    ["someone not in the split", { p4: 600000, p5: 300000, p1: 0 }],
    ["a negative part", { p4: 1000000, p5: -100000 }],
    ["a fractional part", { p4: 600000.5, p5: 299999.5 }],
    ["a part stored as text", { p4: "600000", p5: 300000 }],
  ])("drops a stored group whose expense has shares with %s", (_, shares) => {
    const group = {
      ...flat,
      expenses: [
        {
          id: "e3",
          description: "Dinner",
          amountMinor: 900000,
          paidBy: "p4",
          splitBetween: ["p4", "p5"],
          shares,
          createdAt: "2026-12-20T00:00:00.000Z",
        },
      ],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, groups: [group, lagos] }));
    expect(loadGroups()).toEqual([lagos]);
  });

  it("loads as an empty list when the browser refuses to read storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(loadGroups()).toEqual([]);
  });

  it("lets a failed write surface, so the screen can say the group was not saved", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    expect(() => saveGroups([lagos])).toThrow("QuotaExceededError");
  });
});

describe("backup", () => {
  const settled: Group = {
    ...lagos,
    expenses: [
      { ...lagos.expenses[0]!, date: "2026-12-22", category: "Food and drink", note: "Suya" },
    ],
    settlements: [
      {
        id: "s1",
        from: "p2",
        to: "p1",
        amountMinor: 300000,
        date: "2026-12-22",
        createdAt: "2026-12-22T10:00:00.000Z",
      },
    ],
  };

  it("[AC-4] reads back the same groups it serialized", () => {
    expect(parseGroupsJson(serializeGroups([settled, flat]))).toEqual([settled, flat]);
  });

  it("[AC-4] reads back an empty backup as no groups, not as a refusal", () => {
    expect(parseGroupsJson(serializeGroups([]))).toEqual([]);
  });

  it("[AC-4] serializes exactly what saveGroups stores, so a backup is the stored format", () => {
    saveGroups([settled, flat]);
    expect(serializeGroups([settled, flat])).toBe(localStorage.getItem(STORAGE_KEY));
  });

  it.each(["hello", "{not json", ""])("[AC-4] refuses %j, which is not JSON", (text) => {
    expect(parseGroupsJson(text)).toBeNull();
  });

  it.each([2, 0, "1", null, undefined])("[AC-4] refuses a backup of version %j", (version) => {
    expect(parseGroupsJson(JSON.stringify({ version, groups: [lagos] }))).toBeNull();
  });

  it.each(["[]", "null", "42", '"hello"', '{"version":1}', '{"version":1,"groups":{}}'])(
    "[AC-4] refuses %s, which has no groups list",
    (text) => {
      expect(parseGroupsJson(text)).toBeNull();
    },
  );

  it("[AC-4] refuses the whole backup when one group in it is malformed", () => {
    const broken = { ...flat, id: "g3", currency: "JPY" };
    const text = JSON.stringify({ version: 1, groups: [lagos, broken, flat] });
    expect(parseGroupsJson(text)).toBeNull();
    // Storage, by contrast, keeps what it can still show.
    localStorage.setItem(STORAGE_KEY, text);
    expect(loadGroups()).toEqual([lagos, flat]);
  });

  it("[AC-4] fills in expenses for a group saved before they existed, as loading does", () => {
    const legacy = { id: "g1", name: "Lagos trip", currency: "NGN", people: lagos.people };
    expect(parseGroupsJson(JSON.stringify({ version: 1, groups: [legacy] }))).toEqual([
      { ...legacy, expenses: [] },
    ]);
  });
});

describe("last group", () => {
  it("[AC-4] round-trips the last-opened group id", () => {
    saveLastGroupId("g1");
    expect(loadLastGroupId()).toBe("g1");
    saveLastGroupId("g2");
    expect(loadLastGroupId()).toBe("g2");
  });

  it('[AC-4] stores it under its own key, "fairshare:last-group", leaving groups alone', () => {
    saveGroups([lagos]);
    saveLastGroupId("g1");
    expect(LAST_GROUP_KEY).toBe("fairshare:last-group");
    expect(localStorage.getItem(LAST_GROUP_KEY)).toBe("g1");
    expect(loadGroups()).toEqual([lagos]);
  });

  it("[AC-4] reads null when no group has been opened", () => {
    expect(loadLastGroupId()).toBeNull();
  });

  it("[AC-4] reads null without throwing when the browser refuses to read storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(() => loadLastGroupId()).not.toThrow();
    expect(loadLastGroupId()).toBeNull();
  });

  it("[AC-4] does not throw when the browser refuses to store", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    expect(() => saveLastGroupId("g1")).not.toThrow();
  });

  it("[AC-4] does not throw when storage is missing altogether", () => {
    const access = vi.spyOn(globalThis, "localStorage", "get").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(() => saveLastGroupId("g1")).not.toThrow();
    expect(loadLastGroupId()).toBeNull();
    // Give storage back before afterEach clears it.
    access.mockRestore();
  });
});

describe("clear all data", () => {
  it("[AC-4] removes the groups and the last-opened group, leaving unrelated keys in place", () => {
    saveGroups([lagos, flat]);
    saveLastGroupId("g1");
    localStorage.setItem("someone-else", "keep me");
    clearAllData();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(LAST_GROUP_KEY)).toBeNull();
    expect(localStorage.getItem("someone-else")).toBe("keep me");
    expect(loadGroups()).toEqual([]);
    expect(loadLastGroupId()).toBeNull();
  });

  it("does nothing harmful when there is nothing to clear", () => {
    expect(() => clearAllData()).not.toThrow();
    expect(localStorage.length).toBe(0);
  });

  it("throws when storage is missing altogether, so the screen can say nothing was cleared", () => {
    const access = vi.spyOn(globalThis, "localStorage", "get").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(() => clearAllData()).toThrow("not letting Fairshare");
    access.mockRestore();
  });

  it("lets a failed removal surface, and only removes the groups once nothing else can fail", () => {
    saveGroups([lagos]);
    saveLastGroupId("g1");
    const removeItem = Storage.prototype.removeItem;
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(function (this: Storage, key) {
      if (key === LAST_GROUP_KEY) throw new Error("SecurityError");
      removeItem.call(this, key);
    });
    expect(() => clearAllData()).toThrow("SecurityError");
    expect(loadGroups()).toEqual([lagos]);
  });
});

describe("expense draft", () => {
  const dinner: ExpenseDraft = {
    description: "Dinner",
    amount: "9000",
    date: "2026-12-20",
    category: "Food and drink",
    note: "",
    paidBy: "p1",
    splitBetween: ["p1", "p2"],
    splitMode: "exact",
    exactAmounts: { p1: "4000", p2: "5000" },
    weights: {},
  };

  it("[AC-3] loads a saved draft back equal", () => {
    saveDraft("g1", dinner);
    expect(loadDraft("g1")).toEqual(dinner);
  });

  it("[AC-3] keeps the drafts of two groups apart", () => {
    const rent: ExpenseDraft = { ...dinner, description: "Rent", amount: "1200", paidBy: "p4" };
    saveDraft("g1", dinner);
    saveDraft("g2", rent);
    expect(loadDraft("g1")).toEqual(dinner);
    expect(loadDraft("g2")).toEqual(rent);
    clearDraft("g1");
    expect(loadDraft("g1")).toBeNull();
    expect(loadDraft("g2")).toEqual(rent);
  });

  it("[AC-3] clearDraft removes it", () => {
    saveDraft("g1", dinner);
    clearDraft("g1");
    expect(loadDraft("g1")).toBeNull();
    expect(sessionStorage.getItem(DRAFT_KEY_PREFIX + "g1")).toBeNull();
  });

  it("[AC-3] loads a corrupted stored value as null", () => {
    sessionStorage.setItem(DRAFT_KEY_PREFIX + "g1", "{not json");
    expect(loadDraft("g1")).toBeNull();
    for (const bad of [
      null,
      "Dinner",
      [],
      { ...dinner, amount: 9000 },
      { ...dinner, splitBetween: "p1" },
      { ...dinner, splitMode: "halves" },
      { ...dinner, exactAmounts: { p1: 4000 } },
      { description: "Dinner", amount: "9000" },
    ]) {
      sessionStorage.setItem(DRAFT_KEY_PREFIX + "g1", JSON.stringify(bad));
      expect(loadDraft("g1")).toBeNull();
    }
  });

  it("reads null when nothing was started in the group", () => {
    expect(loadDraft("g1")).toBeNull();
  });

  it("keeps drafts in sessionStorage, leaving the saved groups alone", () => {
    saveGroups([lagos]);
    saveDraft("g1", dinner);
    expect(localStorage.getItem(DRAFT_KEY_PREFIX + "g1")).toBeNull();
    expect(sessionStorage.getItem(DRAFT_KEY_PREFIX + "g1")).not.toBeNull();
    expect(loadGroups()).toEqual([lagos]);
  });

  it("neither throws nor keeps anything when the browser refuses storage", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    expect(() => saveDraft("g1", dinner)).not.toThrow();
    expect(loadDraft("g1")).toBeNull();
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(loadDraft("g1")).toBeNull();
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(() => clearDraft("g1")).not.toThrow();
  });
});
