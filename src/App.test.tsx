// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { App } from "./App";
import type { Group } from "./lib/groups";
import { loadGroups, saveGroups, serializeGroups } from "./lib/storage";

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  window.location.hash = "";
});

function goTo(hash: string) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

describe("App", () => {
  it("states what the product does", () => {
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: /split shared costs/i })).toBeTruthy();
  });

  it("shows the empty state, with the way to start a group, when there are no groups", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: /no groups yet/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: "New group" }).getAttribute("href")).toBe("#/new");
  });

  it("lists saved groups with how many people are in each", () => {
    saveGroups([
      {
        id: "g1",
        name: "Lagos trip",
        currency: "NGN",
        people: [
          { id: "p1", name: "Ada" },
          { id: "p2", name: "Bayo" },
        ],
        expenses: [],
      },
    ]);
    render(<App />);
    expect(screen.queryByTestId("groups-empty")).toBeNull();
    expect(screen.getByText("Lagos trip")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Lagos trip/ }).getAttribute("href")).toBe(
      "#/groups/g1",
    );
    expect(screen.getByText("2 people")).toBeTruthy();
    expect(screen.getByText("No expenses yet")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "New group" })).toHaveLength(1);
  });

  it("shows each group's formatted total and expense count when it has expenses", () => {
    saveGroups([
      {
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
          {
            id: "e2",
            description: "Taxi",
            amountMinor: 300000,
            paidBy: "p2",
            splitBetween: ["p1", "p2"],
            createdAt: "2026-12-20T00:01:00.000Z",
          },
        ],
      },
      {
        id: "g2",
        name: "Flat",
        currency: "GBP",
        people: [
          { id: "p3", name: "Chi" },
          { id: "p4", name: "Dee" },
        ],
        expenses: [
          {
            id: "e3",
            description: "Milk",
            amountMinor: 250,
            paidBy: "p3",
            splitBetween: ["p3", "p4"],
            createdAt: "2026-12-20T00:02:00.000Z",
          },
        ],
      },
    ]);
    render(<App />);

    const items = screen.getByTestId("groups-list").querySelectorAll("li");
    expect(items).toHaveLength(2);
    expect(items[0]?.textContent).toContain("₦12,000.00");
    expect(items[0]?.textContent).toContain("2 expenses");
    expect(items[1]?.textContent).toContain("£2.50");
    expect(items[1]?.textContent).toContain("1 expense");
  });

  it("records all payments in one save and tags the group Settled on the home list", () => {
    saveGroups([
      {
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
      },
      {
        id: "g2",
        name: "Flat",
        currency: "GBP",
        people: [
          { id: "p4", name: "Dee" },
          { id: "p5", name: "Eze" },
        ],
        expenses: [],
      },
    ]);
    render(<App />);
    expect(screen.queryByTestId("settled-tag")).toBeNull();

    goTo("#/groups/g1");
    fireEvent.click(screen.getByRole("button", { name: "Record all payments" }));
    fireEvent.click(screen.getByRole("button", { name: "Record all" }));
    expect(
      loadGroups()[0]?.settlements?.map(({ from, to, amountMinor }) => [from, to, amountMinor]),
    ).toEqual([
      ["p2", "p1", 300000],
      ["p3", "p1", 300000],
    ]);

    goTo("#/");
    const items = screen.getByTestId("groups-list").querySelectorAll("li");
    expect(within(items[0] as HTMLElement).getByTestId("settled-tag").textContent).toBe("Settled");
    expect(within(items[1] as HTMLElement).queryByTestId("settled-tag")).toBeNull();
  });

  it("opens a group page from #/groups/<id> and shows Group not found for an unknown id", () => {
    saveGroups([
      {
        id: "g1",
        name: "Lagos trip",
        currency: "NGN",
        people: [
          { id: "p1", name: "Ada" },
          { id: "p2", name: "Bayo" },
        ],
        expenses: [],
      },
    ]);
    window.location.hash = "#/groups/g1";
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeTruthy();

    goTo("#/groups/missing-id");
    expect(screen.getByRole("heading", { level: 1, name: "Group not found" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "All groups" }).getAttribute("href")).toBe("#/");
  });

  it("shows the new-group screen at #/new and goes home after saving", () => {
    window.location.hash = "#/new";
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "New group" })).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Group name"), { target: { value: "Flat" } });
    fireEvent.change(screen.getByLabelText("Person 1"), { target: { value: "Dee" } });
    fireEvent.change(screen.getByLabelText("Person 2"), { target: { value: "Eze" } });
    fireEvent.click(screen.getByRole("radio", { name: /GBP/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save group" }));
    goTo("#/");

    expect(window.location.hash).toBe("#/");
    expect(screen.getByText("Flat")).toBeTruthy();
    expect(loadGroups()).toMatchObject([
      { name: "Flat", currency: "GBP", people: [{ name: "Dee" }, { name: "Eze" }] },
    ]);
  });

  it("adds an expense on the group screen, shows it formatted, and persists it", () => {
    saveGroups([
      {
        id: "g1",
        name: "Lagos trip",
        currency: "NGN",
        people: [
          { id: "p1", name: "Ada" },
          { id: "p2", name: "Bayo" },
        ],
        expenses: [],
      },
    ]);
    window.location.hash = "#/groups/g1";
    render(<App />);

    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Dinner" } });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "9000" } });
    fireEvent.click(screen.getByRole("button", { name: "Add expense" }));

    const expensesList = screen.getByTestId("expenses-list");
    expect(within(expensesList).getByText("Dinner")).toBeTruthy();
    expect(within(expensesList).getByText("₦9,000.00")).toBeTruthy();
    expect(loadGroups()[0]?.expenses).toMatchObject([
      { description: "Dinner", amountMinor: 900000, paidBy: "p1", splitBetween: ["p1", "p2"] },
    ]);

    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Taxi" } });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "1500" } });
    fireEvent.click(screen.getByRole("button", { name: "Add expense" }));

    const items = screen.getByTestId("expenses-list").querySelectorAll("li");
    expect(items).toHaveLength(2);
    expect(items[0]?.textContent).toContain("Taxi");
    expect(items[1]?.textContent).toContain("Dinner");
    expect(loadGroups()[0]?.expenses.map((e) => e.description)).toEqual(["Taxi", "Dinner"]);
  });

  it("deletes an expense after confirming, and persists the deletion", () => {
    const expense = (id: string, description: string) => ({
      id,
      description,
      amountMinor: 100000,
      paidBy: "p1",
      splitBetween: ["p1", "p2"],
      createdAt: "2026-12-20T00:00:00.000Z",
    });
    saveGroups([
      {
        id: "g1",
        name: "Lagos trip",
        currency: "NGN",
        people: [
          { id: "p1", name: "Ada" },
          { id: "p2", name: "Bayo" },
        ],
        expenses: [expense("e1", "Dinner"), expense("e2", "Taxi")],
      },
    ]);
    window.location.hash = "#/groups/g1";
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Delete Taxi" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(screen.queryByText("Taxi")).toBeNull();
    expect(screen.getByText("Dinner")).toBeTruthy();
    expect(loadGroups()[0]?.expenses.map((e) => e.id)).toEqual(["e1"]);
  });

  it("deletes a group after confirming, goes home, and persists the deletion", () => {
    const group = (id: string, name: string) => ({
      id,
      name,
      currency: "NGN" as const,
      people: [
        { id: `${id}-p1`, name: "Ada" },
        { id: `${id}-p2`, name: "Bayo" },
      ],
      expenses: [],
    });
    saveGroups([group("g1", "Lagos trip"), group("g2", "Office lunch")]);
    window.location.hash = "#/groups/g1";
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Delete group" }));
    const confirm = screen.getByRole("group", { name: /^Delete Lagos trip/ });
    fireEvent.click(within(confirm).getByRole("button", { name: "Delete group" }));

    expect(window.location.hash).toBe("#/");
    expect(screen.getByRole("heading", { level: 1, name: /split shared costs/i })).toBeTruthy();
    expect(screen.queryByText("Lagos trip")).toBeNull();
    expect(screen.getByText("Office lunch")).toBeTruthy();
    expect(loadGroups().map((g) => g.id)).toEqual(["g2"]);
  });

  it("edits an expense in place, keeps its position in the list, and persists the change", () => {
    const expense = (id: string, description: string, amountMinor: number) => ({
      id,
      description,
      amountMinor,
      paidBy: "p1",
      splitBetween: ["p1", "p2"],
      createdAt: "2026-12-20T00:00:00.000Z",
    });
    saveGroups([
      {
        id: "g1",
        name: "Lagos trip",
        currency: "NGN",
        people: [
          { id: "p1", name: "Ada" },
          { id: "p2", name: "Bayo" },
        ],
        expenses: [expense("e1", "Dinner", 900000), expense("e2", "Taxi", 300000)],
      },
      {
        id: "g2",
        name: "Flat",
        currency: "GBP",
        people: [
          { id: "p3", name: "Chi" },
          { id: "p4", name: "Dee" },
        ],
        expenses: [expense("e3", "Groceries", 500000)],
      },
    ]);
    window.location.hash = "#/groups/g1";
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Edit Dinner" }));
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "12000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    const items = screen.getByTestId("expenses-list").querySelectorAll("li");
    expect(items).toHaveLength(2);
    expect(items[0]?.textContent).toContain("Dinner");
    expect(items[0]?.textContent).toContain("₦12,000.00");
    expect(items[1]?.textContent).toContain("Taxi");
    const saved = loadGroups();
    expect(saved[0]?.expenses).toMatchObject([
      { id: "e1", description: "Dinner", amountMinor: 1200000 },
      { id: "e2", description: "Taxi", amountMinor: 300000 },
    ]);
    expect(saved[1]?.expenses).toMatchObject([
      { id: "e3", description: "Groceries", amountMinor: 500000 },
    ]);

    // Editing a later row keeps its position and original metadata.
    fireEvent.click(screen.getByRole("button", { name: "Edit Taxi" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Cab" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    const updatedItems = screen.getByTestId("expenses-list").querySelectorAll("li");
    expect(updatedItems[0]?.textContent).toContain("Dinner");
    expect(updatedItems[1]?.textContent).toContain("Cab");
    expect(loadGroups()[0]?.expenses).toEqual([
      {
        id: "e1",
        description: "Dinner",
        amountMinor: 1200000,
        paidBy: "p1",
        splitBetween: ["p1", "p2"],
        date: "2026-12-20",
        category: "Other",
        createdAt: "2026-12-20T00:00:00.000Z",
      },
      {
        id: "e2",
        description: "Cab",
        amountMinor: 300000,
        paidBy: "p1",
        splitBetween: ["p1", "p2"],
        date: "2026-12-20",
        category: "Other",
        createdAt: "2026-12-20T00:00:00.000Z",
      },
    ]);
  });

  it("opens group settings at #/groups/<id>/settings, saves the new name, and returns to the group", () => {
    saveGroups([
      {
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
      },
      {
        id: "g2",
        name: "Flat",
        currency: "GBP",
        people: [
          { id: "p3", name: "Chi" },
          { id: "p4", name: "Dee" },
        ],
        expenses: [],
      },
    ]);
    window.location.hash = "#/groups/g1/settings";
    render(<App />);

    expect(screen.getByRole("heading", { level: 1, name: "Group settings" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Group name"), {
      target: { value: "Lagos trip 2027" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(window.location.hash).toBe("#/groups/g1");
    goTo("#/groups/g1");

    expect(screen.getByRole("heading", { level: 1, name: "Lagos trip 2027" })).toBeTruthy();
    const saved = loadGroups();
    expect(saved.map((g) => g.name)).toEqual(["Lagos trip 2027", "Flat"]);
    expect(saved[0]?.people).toEqual([
      { id: "p1", name: "Ada" },
      { id: "p2", name: "Bayo" },
    ]);
    expect(saved[0]?.expenses).toHaveLength(1);

    goTo("#/groups/missing-id/settings");
    expect(screen.getByRole("heading", { level: 1, name: "Group not found" })).toBeTruthy();
  });

  it("renames a person in settings, stays there, persists it, and the group page shows the new name", () => {
    saveGroups([
      {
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
      },
    ]);
    window.location.hash = "#/groups/g1/settings";
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Rename Ada" }));
    fireEvent.change(screen.getByLabelText("New name for Ada"), { target: { value: "Adaeze" } });
    fireEvent.submit(screen.getByRole("form", { name: "Rename Ada" }));

    expect(window.location.hash).toBe("#/groups/g1/settings");
    expect(screen.getByRole("heading", { level: 1, name: "Group settings" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rename Adaeze" })).toBeTruthy();
    const saved = loadGroups()[0];
    expect(saved?.people).toEqual([
      { id: "p1", name: "Adaeze" },
      { id: "p2", name: "Bayo" },
    ]);
    expect(saved?.expenses[0]?.paidBy).toBe("p1");

    goTo("#/groups/g1");
    expect(within(screen.getByTestId("expenses-list")).getByText("Adaeze")).toBeTruthy();
  });

  it("removes a person in settings, stays there, persists it, and the group page no longer offers them", () => {
    saveGroups([
      {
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
            splitBetween: ["p1", "p2"],
            createdAt: "2026-12-20T00:00:00.000Z",
          },
        ],
      },
    ]);
    window.location.hash = "#/groups/g1/settings";
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Remove Chi" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));

    expect(window.location.hash).toBe("#/groups/g1/settings");
    expect(screen.getByRole("heading", { level: 1, name: "Group settings" })).toBeTruthy();
    expect(screen.getByTestId("people-list").textContent).not.toContain("Chi");
    const saved = loadGroups()[0];
    expect(saved?.people).toEqual([
      { id: "p1", name: "Ada" },
      { id: "p2", name: "Bayo" },
    ]);
    expect(saved?.expenses).toHaveLength(1);

    goTo("#/groups/g1");
    const forWhom = screen.getByRole("group", { name: "For whom" });
    expect(within(forWhom).queryByRole("checkbox", { name: "Chi" })).toBeNull();
    expect(within(forWhom).getAllByRole("checkbox")).toHaveLength(2);
  });

  it("says the groups were not restored, and keeps what is here, when the browser refuses to store", async () => {
    const here: Group = {
      id: "g1",
      name: "Flat",
      currency: "GBP",
      people: [
        { id: "p1", name: "Dee" },
        { id: "p2", name: "Eze" },
      ],
      expenses: [],
    };
    const backup: Group = { ...here, id: "g2", name: "Lagos trip", currency: "NGN" };
    saveGroups([here]);
    render(<App />);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });

    const text = serializeGroups([backup]);
    const file = new File([text], "backup.json", { type: "application/json" });
    // jsdom's File has no text(); every browser Fairshare supports does.
    Object.defineProperty(file, "text", { value: () => Promise.resolve(text) });
    fireEvent.change(screen.getByTestId("restore-file"), { target: { files: [file] } });
    const confirm = await screen.findByRole("group", {
      name: "Restore 1 group? This replaces the groups on this phone.",
    });
    fireEvent.click(within(confirm).getByRole("button", { name: "Restore" }));

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toMatch(/^Your groups were not restored/),
    );
    expect(screen.queryByText(/^Restored/)).toBeNull();
    expect(within(screen.getByTestId("groups-list")).getByText("Flat")).toBeTruthy();
    expect(within(screen.getByTestId("groups-list")).queryByText("Lagos trip")).toBeNull();
    expect(loadGroups()).toEqual([here]);
  });
});
