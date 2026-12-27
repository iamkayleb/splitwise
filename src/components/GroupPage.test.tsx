// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Expense, Group, Settlement } from "../lib/groups";
import { amountProblem } from "../lib/money";
import { groupSummary } from "../lib/summary";
import { GroupPage } from "./GroupPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

const group: Group = {
  id: "g1",
  name: "Lagos trip",
  currency: "NGN",
  people: [
    { id: "p1", name: "Ada" },
    { id: "p2", name: "Bayo" },
    { id: "p3", name: "Chi" },
  ],
  expenses: [],
};

function renderGroupPage(
  targetGroup: Group | undefined,
  handlers: {
    onAddExpense?: (groupId: string, expense: Expense) => void;
    onEditExpense?: (groupId: string, expense: Expense) => void;
    onDeleteExpense?: (groupId: string, expenseId: string) => void;
    onRecordPayment?: (groupId: string, settlement: Settlement) => void;
    onRecordPayments?: (groupId: string, settlements: Settlement[]) => void;
    onDeletePayment?: (groupId: string, settlementId: string) => void;
    onDeleteGroup?: (groupId: string) => void;
  } = {},
) {
  return render(
    <GroupPage
      group={targetGroup}
      onAddExpense={handlers.onAddExpense ?? vi.fn()}
      onEditExpense={handlers.onEditExpense ?? vi.fn()}
      onDeleteExpense={handlers.onDeleteExpense ?? vi.fn()}
      onRecordPayment={handlers.onRecordPayment ?? vi.fn()}
      onRecordPayments={handlers.onRecordPayments ?? vi.fn()}
      onDeletePayment={handlers.onDeletePayment ?? vi.fn()}
      onDeleteGroup={handlers.onDeleteGroup ?? vi.fn()}
    />,
  );
}

describe("GroupPage", () => {
  it("shows Group not found with a link home when group is missing", () => {
    renderGroupPage(undefined);
    expect(screen.getByRole("heading", { level: 1, name: "Group not found" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "All groups" }).getAttribute("href")).toBe("#/");
  });

  it("links to the group's settings screen from the header", () => {
    renderGroupPage(group);
    expect(screen.getByRole("link", { name: "Settings" }).getAttribute("href")).toBe(
      "#/groups/g1/settings",
    );
  });

  it("shows an empty state when the group has no expenses yet", () => {
    renderGroupPage(group);
    expect(screen.getByTestId("expenses-empty")).toBeTruthy();
  });

  it("says No expenses yet in the Balances section instead of listing zeros", () => {
    renderGroupPage(group);
    const balances = screen.getByRole("region", { name: "Balances" });
    expect(within(balances).getByText("No expenses yet")).toBeTruthy();
    expect(within(balances).queryByRole("listitem")).toBeNull();
  });

  it("shows Everyone is settled up in Settle up when all balances are zero", () => {
    renderGroupPage(group);
    const settle = screen.getByRole("region", { name: "Settle up" });
    expect(within(settle).getByText("Everyone is settled up")).toBeTruthy();
    expect(within(settle).queryByRole("listitem")).toBeNull();

    cleanup();
    const selfPaid: Group = {
      ...group,
      expenses: [
        {
          id: "e1",
          description: "Coffee",
          amountMinor: 50000,
          paidBy: "p1",
          splitBetween: ["p1"],
          createdAt: "2026-12-20T00:00:00.000Z",
        },
      ],
    };
    renderGroupPage(selfPaid);
    const settleAfter = screen.getByRole("region", { name: "Settle up" });
    expect(within(settleAfter).getByText("Everyone is settled up")).toBeTruthy();
    expect(
      within(settleAfter).getByText("All balances are zero, so no payments are needed."),
    ).toBeTruthy();
    expect(within(settleAfter).queryByRole("listitem")).toBeNull();

    cleanup();
    const cancelling: Group = {
      ...group,
      expenses: [
        {
          id: "e1",
          description: "Lunch",
          amountMinor: 1000,
          paidBy: "p1",
          splitBetween: ["p1", "p2"],
          createdAt: "2026-12-20T00:00:00.000Z",
        },
        {
          id: "e2",
          description: "Drinks",
          amountMinor: 1000,
          paidBy: "p2",
          splitBetween: ["p1", "p2"],
          createdAt: "2026-12-20T00:01:00.000Z",
        },
      ],
    };
    renderGroupPage(cancelling);
    const settleCancelling = screen.getByRole("region", { name: "Settle up" });
    expect(within(settleCancelling).getByText("Everyone is settled up")).toBeTruthy();
    expect(within(settleCancelling).queryByRole("listitem")).toBeNull();
  });

  it("lists every person's balance in the group's order and shows the settle-up plan below", () => {
    const withExpenses: Group = {
      ...group,
      people: [...group.people, { id: "p4", name: "Dayo" }],
      expenses: [
        {
          id: "e1",
          description: "Dinner",
          amountMinor: 900000,
          paidBy: "p1",
          splitBetween: ["p1", "p2", "p3"],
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
    };

    renderGroupPage(withExpenses);
    const balances = screen.getByRole("region", { name: "Balances" });
    expect(
      within(balances)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      "Ada is owed ₦4,500.00",
      "Bayo owes ₦1,500.00",
      "Chi owes ₦3,000.00",
      "Dayo is settled up",
    ]);

    const settle = screen.getByRole("region", { name: "Settle up" });
    expect(
      within(settle)
        .getAllByTestId("settle-payment")
        .map((item) => item.textContent),
    ).toEqual(["Chi pays Ada ₦3,000.00", "Bayo pays Ada ₦1,500.00"]);
    expect(within(settle).getAllByRole("listitem")).toHaveLength(2);
    expect(
      Boolean(balances.compareDocumentPosition(settle) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);
  });

  it("submits a valid expense and resets the form", () => {
    const onAddExpense = vi.fn<(groupId: string, expense: Expense) => void>();
    renderGroupPage(group, { onAddExpense });

    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Dinner" } });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "9000" } });
    fireEvent.click(within(screen.getByRole("group", { name: "Paid by" })).getByLabelText("Bayo"));
    fireEvent.click(screen.getByRole("button", { name: "Add expense" }));

    expect(onAddExpense).toHaveBeenCalledTimes(1);
    const [groupId, expense] = onAddExpense.mock.calls[0]!;
    expect(groupId).toBe("g1");
    expect(expense).toMatchObject({
      description: "Dinner",
      amountMinor: 900000,
      paidBy: "p2",
      splitBetween: ["p1", "p2", "p3"],
    });
    expect((screen.getByLabelText("Description") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Amount") as HTMLInputElement).value).toBe("");
  });

  it("shows what is left to assign as exact parts are typed, then saves them as shares", () => {
    const onAddExpense = vi.fn<(groupId: string, expense: Expense) => void>();
    renderGroupPage(group, { onAddExpense });

    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Dinner" } });
    fireEvent.click(within(screen.getByRole("group", { name: "For whom" })).getByLabelText("Chi"));
    fireEvent.click(
      within(screen.getByRole("group", { name: "How to split" })).getByLabelText("Exact amounts"),
    );
    const parts = screen.getByRole("group", { name: "Each person's part" });
    expect(within(parts).queryByLabelText("Chi")).toBeNull();
    expect(within(parts).getByText(/left to assign/i).textContent).toBe(
      "Enter the amount above to see what is left to assign.",
    );

    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "9000" } });
    expect(within(parts).getByText(/left to assign/i).textContent).toBe(
      "Left to assign: ₦9,000.00",
    );
    fireEvent.change(within(parts).getByLabelText("Ada"), { target: { value: "6000" } });
    fireEvent.change(within(parts).getByLabelText("Bayo"), { target: { value: "4000" } });
    expect(within(parts).getByText(/assigned/).textContent).toBe(
      "₦1,000.00 more than the amount is assigned. Lower someone's part.",
    );
    fireEvent.change(within(parts).getByLabelText("Bayo"), { target: { value: "3000" } });
    expect(within(parts).getByText(/left to assign/i).textContent).toBe("Left to assign: ₦0.00");

    fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
    expect(onAddExpense).toHaveBeenCalledTimes(1);
    expect(onAddExpense.mock.calls[0]![1]).toMatchObject({
      amountMinor: 900000,
      splitBetween: ["p1", "p2"],
      shares: { p1: 600000, p2: 300000 },
    });
    expect(screen.queryByRole("group", { name: "Each person's part" })).toBeNull();
  });

  it("totals the shares as they are typed, then saves the divided amount as shares", () => {
    const onAddExpense = vi.fn<(groupId: string, expense: Expense) => void>();
    renderGroupPage(group, { onAddExpense });

    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Rent" } });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "120000" } });
    fireEvent.click(
      within(screen.getByRole("group", { name: "How to split" })).getByLabelText("By shares"),
    );
    const shares = screen.getByRole("group", { name: "Each person's shares" });
    expect(within(shares).getByText(/in total/).textContent).toBe("0 shares in total");
    fireEvent.change(within(shares).getByLabelText("Ada"), { target: { value: "2" } });
    fireEvent.change(within(shares).getByLabelText("Bayo"), { target: { value: "1" } });
    fireEvent.change(within(shares).getByLabelText("Chi"), { target: { value: "1" } });
    expect(within(shares).getByText(/in total/).textContent).toBe("4 shares in total");

    fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
    expect(onAddExpense).toHaveBeenCalledTimes(1);
    expect(onAddExpense.mock.calls[0]![1]).toMatchObject({
      amountMinor: 12000000,
      splitBetween: ["p1", "p2", "p3"],
      shares: { p1: 6000000, p2: 3000000, p3: 3000000 },
    });
    expect(screen.queryByRole("group", { name: "Each person's shares" })).toBeNull();
  });

  it("refuses percentages that do not add up to 100 and moves focus to the first one", () => {
    const onAddExpense = vi.fn<(groupId: string, expense: Expense) => void>();
    renderGroupPage(group, { onAddExpense });

    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Fuel" } });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "10000" } });
    fireEvent.click(
      within(screen.getByRole("group", { name: "How to split" })).getByLabelText("By percent"),
    );
    const percentages = screen.getByRole("group", { name: "Each person's percentage" });
    fireEvent.change(within(percentages).getByLabelText("Ada"), { target: { value: "50" } });
    fireEvent.change(within(percentages).getByLabelText("Bayo"), { target: { value: "25" } });
    fireEvent.change(within(percentages).getByLabelText("Chi"), { target: { value: "15" } });
    expect(within(percentages).getByText(/^Total/).textContent).toBe("Total: 90% of 100%");

    fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
    expect(onAddExpense).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("The percentages add up to 90%, not 100%.");
    expect(document.activeElement).toBe(within(percentages).getByLabelText("Ada"));
  });

  it("shows each expense with description, formatted amount, and payer", () => {
    const withExpenses: Group = {
      ...group,
      expenses: [
        {
          id: "e1",
          description: "Dinner",
          amountMinor: 900000,
          paidBy: "p1",
          splitBetween: ["p1", "p2", "p3"],
          createdAt: "2026-12-20T00:00:00.000Z",
        },
        {
          id: "e2",
          description: "Taxi",
          amountMinor: 150050,
          paidBy: "p2",
          splitBetween: ["p2", "p3"],
          createdAt: "2026-12-20T00:01:00.000Z",
        },
      ],
    };

    renderGroupPage(withExpenses);
    const list = screen.getByTestId("expenses-list");
    expect(within(list).getByText("Dinner")).toBeTruthy();
    expect(within(list).getByText("₦9,000.00")).toBeTruthy();
    expect(within(list).getByText("Ada")).toBeTruthy();
    expect(within(list).getByText("for everyone (3 people)")).toBeTruthy();

    expect(within(list).getByText("Taxi")).toBeTruthy();
    expect(within(list).getByText("₦1,500.50")).toBeTruthy();
    expect(within(list).getByText("Bayo")).toBeTruthy();
    expect(within(list).getByText("for Bayo, Chi")).toBeTruthy();
  });

  it("falls back cleanly when an expense references an unknown person id", () => {
    const withUnknown: Group = {
      ...group,
      expenses: [
        {
          id: "e3",
          description: "Snacks",
          amountMinor: 500,
          paidBy: "missing-payer",
          splitBetween: ["missing-recipient"],
          createdAt: "2026-12-20T00:02:00.000Z",
        },
      ],
    };

    renderGroupPage(withUnknown);
    const list = screen.getByTestId("expenses-list");
    expect(within(list).getByText("Someone")).toBeTruthy();
    expect(within(list).getByText("for unknown people")).toBeTruthy();
  });

  it("refuses invalid drafts, says what to fix, and focuses the first invalid field", () => {
    const onAddExpense = vi.fn();
    renderGroupPage(group, { onAddExpense });

    // Uncheck everyone under For whom
    const forWhom = screen.getByRole("group", { name: "For whom" });
    fireEvent.click(within(forWhom).getByLabelText("Ada"));
    fireEvent.click(within(forWhom).getByLabelText("Bayo"));
    fireEvent.click(within(forWhom).getByLabelText("Chi"));
    fireEvent.click(screen.getByRole("button", { name: "Add expense" }));

    expect(onAddExpense).not.toHaveBeenCalled();
    const alerts = screen.getAllByRole("alert").map((a) => a.textContent);
    expect(alerts).toEqual([
      "Say what the expense was for.",
      "Enter an amount.",
      "Select at least one person under For whom.",
    ]);
    expect(document.activeElement).toBe(screen.getByLabelText("Description"));
  });

  it("focuses the amount field when description is valid but amount is invalid", () => {
    const onAddExpense = vi.fn();
    renderGroupPage(group, { onAddExpense });

    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Dinner" } });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Add expense" }));

    expect(onAddExpense).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("Enter an amount greater than zero.");
    expect(document.activeElement).toBe(screen.getByLabelText("Amount"));
  });

  it("tells the person when the browser refuses to store the expense", () => {
    renderGroupPage(group, {
      onAddExpense: () => {
        throw new Error("QuotaExceededError");
      },
    });
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Dinner" } });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "9000" } });
    fireEvent.click(screen.getByRole("button", { name: "Add expense" }));

    expect(screen.getByRole("alert").textContent).toMatch(/not saved/);
  });

  describe("expense dates", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    const taxi: Expense = {
      id: "e1",
      description: "Taxi",
      amountMinor: 300000,
      paidBy: "p1",
      splitBetween: ["p1", "p2"],
      date: "2026-12-22",
      createdAt: "2026-12-24T09:00:00.000Z",
    };
    const dinner: Expense = {
      ...taxi,
      id: "e2",
      description: "Dinner",
      date: "2026-12-24",
      createdAt: "2026-12-24T09:01:00.000Z",
    };
    const lunch: Expense = {
      ...taxi,
      id: "e3",
      description: "Lunch",
      date: "2026-12-23",
      createdAt: "2026-12-24T09:02:00.000Z",
    };

    it("opens the add form on today's date and stores the date chosen", () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(2026, 11, 25, 10, 0));
      const onAddExpense = vi.fn();
      renderGroupPage(group, { onAddExpense });

      const dateInput = screen.getByLabelText("Date") as HTMLInputElement;
      expect(dateInput.type).toBe("date");
      expect(dateInput.value).toBe("2026-12-25");

      fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Taxi" } });
      fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "3000" } });
      fireEvent.change(dateInput, { target: { value: "2026-12-22" } });
      fireEvent.click(screen.getByRole("button", { name: "Add expense" }));

      expect(onAddExpense).toHaveBeenCalledWith(
        "g1",
        expect.objectContaining({ description: "Taxi", date: "2026-12-22" }),
      );
      expect((screen.getByLabelText("Date") as HTMLInputElement).value).toBe("2026-12-25");
    });

    it("refuses an empty date and moves focus to it", () => {
      const onAddExpense = vi.fn();
      renderGroupPage(group, { onAddExpense });

      fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Taxi" } });
      fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "3000" } });
      fireEvent.change(screen.getByLabelText("Date"), { target: { value: "" } });
      fireEvent.click(screen.getByRole("button", { name: "Add expense" }));

      expect(onAddExpense).not.toHaveBeenCalled();
      expect(screen.getByRole("alert").textContent).toBe("Choose the date this was spent.");
      expect(document.activeElement).toBe(screen.getByLabelText("Date"));
    });

    it("lists the most recent date first and shows each expense's date", () => {
      renderGroupPage({ ...group, expenses: [taxi, dinner, lunch] });

      const items = within(screen.getByTestId("expenses-list")).getAllByRole("listitem");
      expect(items.map((item) => item.querySelector("p")?.textContent)).toEqual([
        "Dinner",
        "Lunch",
        "Taxi",
      ]);
      expect(items.map((item) => item.querySelector("time")?.textContent)).toEqual([
        "24 Dec 2026",
        "23 Dec 2026",
        "22 Dec 2026",
      ]);
      expect(items[0]?.querySelector("time")?.getAttribute("dateTime")).toBe("2026-12-24");
    });

    it("dates an expense saved before dates existed by the day it was entered", () => {
      const undated: Expense = { ...taxi };
      delete undated.date;
      renderGroupPage({ ...group, expenses: [undated] });

      expect(screen.getByTestId("expenses-list").querySelector("time")?.textContent).toBe(
        "24 Dec 2026",
      );
      fireEvent.click(screen.getByRole("button", { name: "Edit Taxi" }));
      expect((screen.getByLabelText("Date") as HTMLInputElement).value).toBe("2026-12-24");
    });

    it("fills the expense's date when editing and saves the new one", () => {
      const onEditExpense = vi.fn();
      renderGroupPage({ ...group, expenses: [taxi, dinner, lunch] }, { onEditExpense });

      fireEvent.click(screen.getByRole("button", { name: "Edit Taxi" }));
      expect((screen.getByLabelText("Date") as HTMLInputElement).value).toBe("2026-12-22");

      fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-25" } });
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      expect(onEditExpense).toHaveBeenCalledWith("g1", {
        ...taxi,
        date: "2026-12-25",
        category: "Other",
      });
    });
  });

  describe("expense categories", () => {
    const taxi: Expense = {
      id: "e1",
      description: "Taxi",
      amountMinor: 300000,
      paidBy: "p1",
      splitBetween: ["p1", "p2"],
      date: "2026-12-22",
      category: "Transport",
      createdAt: "2026-12-22T09:00:00.000Z",
    };

    function addTaxi() {
      fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Taxi" } });
      fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "3000" } });
    }

    it("offers the six categories, starts on Other, and stores the one chosen", () => {
      const onAddExpense = vi.fn();
      renderGroupPage(group, { onAddExpense });

      const select = screen.getByLabelText("Category") as HTMLSelectElement;
      expect(Array.from(select.options, (option) => option.value)).toEqual([
        "Food and drink",
        "Transport",
        "Accommodation",
        "Groceries",
        "Activities",
        "Other",
      ]);
      expect(select.value).toBe("Other");

      addTaxi();
      fireEvent.change(select, { target: { value: "Transport" } });
      fireEvent.click(screen.getByRole("button", { name: "Add expense" }));

      expect(onAddExpense).toHaveBeenCalledWith(
        "g1",
        expect.objectContaining({ description: "Taxi", category: "Transport" }),
      );
      expect((screen.getByLabelText("Category") as HTMLSelectElement).value).toBe("Other");
    });

    it("stores Other when no category is chosen", () => {
      const onAddExpense = vi.fn();
      renderGroupPage(group, { onAddExpense });

      addTaxi();
      fireEvent.click(screen.getByRole("button", { name: "Add expense" }));

      expect(onAddExpense).toHaveBeenCalledWith(
        "g1",
        expect.objectContaining({ description: "Taxi", category: "Other" }),
      );
    });

    it("shows each expense's category on its row, and Other for one saved before categories", () => {
      const uncategorized: Expense = { ...taxi, id: "e2", description: "Dinner" };
      delete uncategorized.category;
      renderGroupPage({ ...group, expenses: [taxi, uncategorized] });

      const list = within(screen.getByTestId("expenses-list"));
      expect(list.getByText("Taxi").closest("li")?.textContent).toContain("Transport");
      expect(list.getByText("Dinner").closest("li")?.textContent).toContain("Other");
    });

    it("fills the expense's category when editing and saves the new one", () => {
      const onEditExpense = vi.fn();
      renderGroupPage({ ...group, expenses: [taxi] }, { onEditExpense });

      fireEvent.click(screen.getByRole("button", { name: "Edit Taxi" }));
      const select = screen.getByLabelText("Category") as HTMLSelectElement;
      expect(select.value).toBe("Transport");

      fireEvent.change(select, { target: { value: "Activities" } });
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      expect(onEditExpense).toHaveBeenCalledWith("g1", { ...taxi, category: "Activities" });
    });
  });

  describe("expense notes", () => {
    const dinner: Expense = {
      id: "e1",
      description: "Dinner",
      amountMinor: 1800000,
      paidBy: "p1",
      splitBetween: ["p1", "p2"],
      date: "2026-12-22",
      category: "Food and drink",
      note: "Includes Bayo's birthday cake",
      createdAt: "2026-12-22T09:00:00.000Z",
    };

    function addDinner() {
      fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Dinner" } });
      fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "18000" } });
    }

    it("counts down the characters left, ignoring spaces around the note", () => {
      renderGroupPage(group);
      const note = screen.getByLabelText("Note");
      expect(note.getAttribute("aria-describedby")).toBe("expense-note-left");
      expect(screen.getByText("200 characters left")).toBeTruthy();

      fireEvent.change(note, { target: { value: "  Cake  " } });
      expect(screen.getByText("196 characters left")).toBeTruthy();

      fireEvent.change(note, { target: { value: "x".repeat(199) } });
      expect(screen.getByText("1 character left")).toBeTruthy();

      fireEvent.change(note, { target: { value: "x".repeat(202) } });
      expect(screen.getByText("2 characters too many")).toBeTruthy();
    });

    it("stores the note trimmed and clears the field after adding", () => {
      const onAddExpense = vi.fn();
      renderGroupPage(group, { onAddExpense });

      addDinner();
      fireEvent.change(screen.getByLabelText("Note"), {
        target: { value: " Includes Bayo's birthday cake " },
      });
      fireEvent.click(screen.getByRole("button", { name: "Add expense" }));

      expect(onAddExpense).toHaveBeenCalledWith(
        "g1",
        expect.objectContaining({ note: "Includes Bayo's birthday cake" }),
      );
      expect((screen.getByLabelText("Note") as HTMLTextAreaElement).value).toBe("");
    });

    it("refuses a note of 201 characters and moves focus to it", () => {
      const onAddExpense = vi.fn();
      renderGroupPage(group, { onAddExpense });

      addDinner();
      fireEvent.change(screen.getByLabelText("Note"), { target: { value: "x".repeat(201) } });
      fireEvent.click(screen.getByRole("button", { name: "Add expense" }));

      expect(onAddExpense).not.toHaveBeenCalled();
      expect(screen.getByRole("alert").textContent).toBe("Keep the note to 200 characters.");
      expect(document.activeElement).toBe(screen.getByLabelText("Note"));
    });

    it("shows the note under its row, and nothing for an expense without one", () => {
      const taxi: Expense = { ...dinner, id: "e2", description: "Taxi" };
      delete taxi.note;
      renderGroupPage({ ...group, expenses: [dinner, taxi] });

      const list = within(screen.getByTestId("expenses-list"));
      expect(list.getByText("Includes Bayo's birthday cake").closest("li")?.textContent).toContain(
        "Dinner",
      );
      expect(list.getByText("Taxi").closest("li")?.textContent).not.toContain("birthday");
    });

    it("fills the note when editing, and clearing it saves the expense without one", () => {
      const onEditExpense = vi.fn();
      renderGroupPage({ ...group, expenses: [dinner] }, { onEditExpense });

      fireEvent.click(screen.getByRole("button", { name: "Edit Dinner" }));
      const note = screen.getByLabelText("Note") as HTMLTextAreaElement;
      expect(note.value).toBe("Includes Bayo's birthday cake");

      fireEvent.change(note, { target: { value: "" } });
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      const withoutNote: Expense = { ...dinner };
      delete withoutNote.note;
      expect(onEditExpense).toHaveBeenCalledWith("g1", withoutNote);
    });
  });

  describe("searching expenses", () => {
    const base = {
      amountMinor: 600000,
      paidBy: "p1",
      splitBetween: ["p1", "p2"],
      date: "2026-12-22",
    };
    const airport: Expense = {
      ...base,
      id: "e1",
      description: "Taxi to airport",
      category: "Transport",
      createdAt: "2026-12-22T08:00:00.000Z",
    };
    const dinner: Expense = {
      ...base,
      id: "e2",
      description: "Dinner",
      category: "Food and drink",
      note: "Bayo's birthday",
      paidBy: "p2",
      createdAt: "2026-12-22T09:00:00.000Z",
    };
    const home: Expense = {
      ...base,
      id: "e3",
      description: "Taxi home",
      category: "Transport",
      createdAt: "2026-12-22T10:00:00.000Z",
    };
    const trip: Group = { ...group, expenses: [airport, dinner, home] };

    function shownDescriptions() {
      return within(screen.getByTestId("expenses-list"))
        .getAllByRole("listitem")
        .map((row) => row.querySelector("p")?.textContent);
    }

    it("offers no search while the group has no expenses", () => {
      renderGroupPage(group);
      expect(screen.queryByLabelText("Search expenses")).toBeNull();
      expect(screen.queryByLabelText("Filter by category")).toBeNull();
      expect(screen.queryByLabelText("Filter by person")).toBeNull();
    });

    it("filters by person, keeping what they paid or have a part in", () => {
      renderGroupPage(trip);
      const person = screen.getByLabelText("Filter by person") as HTMLSelectElement;
      expect(person.value).toBe("all");
      expect(
        within(person)
          .getAllByRole("option")
          .map((o) => o.textContent),
      ).toEqual(["Everyone", "Ada", "Bayo", "Chi"]);

      // Bayo paid dinner and has a part in every expense; Chi is in none.
      fireEvent.change(person, { target: { value: "p2" } });
      expect(shownDescriptions()).toEqual(["Taxi home", "Dinner", "Taxi to airport"]);

      fireEvent.change(person, { target: { value: "p3" } });
      expect(screen.getByText("No expenses match.")).toBeTruthy();
    });

    it("shows only expenses whose description or note contains the search, ignoring case", () => {
      renderGroupPage(trip);
      const search = screen.getByLabelText("Search expenses");

      fireEvent.change(search, { target: { value: "TAXI" } });
      expect(shownDescriptions()).toEqual(["Taxi home", "Taxi to airport"]);

      fireEvent.change(search, { target: { value: "birthday" } });
      expect(shownDescriptions()).toEqual(["Dinner"]);
    });

    it("filters by category without changing the balances", () => {
      renderGroupPage(trip);
      const balancesBefore = screen.getByTestId("balances-list").textContent;

      fireEvent.change(screen.getByLabelText("Filter by category"), {
        target: { value: "Food and drink" },
      });

      expect(shownDescriptions()).toEqual(["Dinner"]);
      expect(screen.getByTestId("balances-list").textContent).toBe(balancesBefore);
    });

    it("says when nothing matches, and Clear search resets every filter and returns focus", () => {
      renderGroupPage(trip);
      const search = screen.getByLabelText("Search expenses") as HTMLInputElement;
      const filter = screen.getByLabelText("Filter by category") as HTMLSelectElement;
      const person = screen.getByLabelText("Filter by person") as HTMLSelectElement;
      fireEvent.change(filter, { target: { value: "Transport" } });
      fireEvent.change(person, { target: { value: "p1" } });
      fireEvent.change(search, { target: { value: "hotel" } });

      expect(screen.queryByTestId("expenses-list")).toBeNull();
      expect(screen.getByText("No expenses match.")).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: "Clear search" }));

      expect(search.value).toBe("");
      expect(filter.value).toBe("all");
      expect(person.value).toBe("all");
      expect(shownDescriptions()).toEqual(["Taxi home", "Dinner", "Taxi to airport"]);
      expect(document.activeElement).toBe(search);
    });
  });

  describe("editing an expense", () => {
    const withTwo: Group = {
      ...group,
      expenses: [
        {
          id: "e1",
          description: "Dinner",
          amountMinor: 900000,
          paidBy: "p1",
          splitBetween: ["p1", "p2", "p3"],
          createdAt: "2026-12-20T00:00:00.000Z",
        },
        {
          id: "e2",
          description: "Taxi",
          amountMinor: 150050,
          paidBy: "p2",
          splitBetween: ["p2", "p3"],
          createdAt: "2026-12-20T00:01:00.000Z",
        },
      ],
    };

    it("names the expense in each row's Edit button", () => {
      renderGroupPage(withTwo);
      expect(screen.getByRole("button", { name: "Edit Dinner" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Edit Taxi" })).toBeTruthy();
    });

    it("fills the form, switches heading and submit button, shows Cancel, and saves changes", () => {
      const onEditExpense = vi.fn<(groupId: string, expense: Expense) => void>();
      const onAddExpense = vi.fn();
      renderGroupPage(withTwo, { onAddExpense, onEditExpense });

      fireEvent.click(screen.getByRole("button", { name: "Edit Taxi" }));

      expect(screen.getByRole("heading", { level: 2, name: "Edit expense" })).toBeTruthy();
      expect((screen.getByLabelText("Description") as HTMLInputElement).value).toBe("Taxi");
      expect((screen.getByLabelText("Amount") as HTMLInputElement).value).toBe("1500.50");
      expect(
        (
          within(screen.getByRole("group", { name: "Paid by" })).getByLabelText(
            "Bayo",
          ) as HTMLInputElement
        ).checked,
      ).toBe(true);
      const forWhom = screen.getByRole("group", { name: "For whom" });
      expect((within(forWhom).getByLabelText("Ada") as HTMLInputElement).checked).toBe(false);
      expect((within(forWhom).getByLabelText("Bayo") as HTMLInputElement).checked).toBe(true);
      expect((within(forWhom).getByLabelText("Chi") as HTMLInputElement).checked).toBe(true);
      expect(document.activeElement).toBe(screen.getByLabelText("Description"));

      fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "2000" } });
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      expect(onAddExpense).not.toHaveBeenCalled();
      expect(onEditExpense).toHaveBeenCalledTimes(1);
      expect(onEditExpense).toHaveBeenCalledWith("g1", {
        id: "e2",
        description: "Taxi",
        amountMinor: 200000,
        paidBy: "p2",
        splitBetween: ["p2", "p3"],
        date: "2026-12-20",
        category: "Other",
        createdAt: "2026-12-20T00:01:00.000Z",
      });
      expect(screen.getByRole("heading", { level: 2, name: "Add expense" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Add expense" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
      expect((screen.getByLabelText("Description") as HTMLInputElement).value).toBe("");
    });

    it("refuses invalid edits and lets Cancel restore Add expense mode", () => {
      const onEditExpense = vi.fn();
      renderGroupPage(withTwo, { onEditExpense });

      fireEvent.click(screen.getByRole("button", { name: "Edit Dinner" }));
      fireEvent.change(screen.getByLabelText("Description"), { target: { value: "" } });
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      expect(onEditExpense).not.toHaveBeenCalled();
      expect(screen.getByRole("alert").textContent).toBe("Say what the expense was for.");
      expect(screen.getByRole("heading", { level: 2, name: "Edit expense" })).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.getByRole("heading", { level: 2, name: "Add expense" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Add expense" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
      expect((screen.getByLabelText("Description") as HTMLInputElement).value).toBe("");
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Edit Dinner" }));
    });

    it("leaves edit mode if the edited expense is deleted", () => {
      renderGroupPage(withTwo);
      fireEvent.click(screen.getByRole("button", { name: "Edit Dinner" }));
      expect(screen.getByRole("heading", { level: 2, name: "Edit expense" })).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: "Delete Dinner" }));
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));

      expect(screen.getByRole("heading", { level: 2, name: "Add expense" })).toBeTruthy();
      expect((screen.getByLabelText("Description") as HTMLInputElement).value).toBe("");
    });

    it("tells the person when the browser refuses to store the edited expense", () => {
      renderGroupPage(withTwo, {
        onEditExpense: () => {
          throw new Error("QuotaExceededError");
        },
      });
      fireEvent.click(screen.getByRole("button", { name: "Edit Dinner" }));
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      expect(screen.getByRole("alert").textContent).toMatch(/not saved/);
      expect(screen.getByRole("heading", { level: 2, name: "Edit expense" })).toBeTruthy();
    });

    it("clears prior errors and open delete confirmation when starting an edit, and saves updated payer and split", () => {
      const onEditExpense = vi.fn<(groupId: string, expense: Expense) => void>();
      renderGroupPage(withTwo, { onEditExpense });

      // Trigger add-mode validation errors and open a delete confirmation on another row.
      fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
      expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
      fireEvent.click(screen.getByRole("button", { name: "Delete Taxi" }));
      expect(screen.getByText("Delete this expense?")).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: "Edit Dinner" }));
      expect(screen.queryAllByRole("alert")).toHaveLength(0);
      expect(screen.queryByText("Delete this expense?")).toBeNull();

      fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Supper" } });
      fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "6000" } });
      fireEvent.click(within(screen.getByRole("group", { name: "Paid by" })).getByLabelText("Chi"));
      fireEvent.click(
        within(screen.getByRole("group", { name: "For whom" })).getByLabelText("Bayo"),
      );
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      expect(onEditExpense).toHaveBeenCalledWith("g1", {
        id: "e1",
        description: "Supper",
        amountMinor: 600000,
        paidBy: "p3",
        splitBetween: ["p1", "p3"],
        date: "2026-12-20",
        category: "Other",
        createdAt: "2026-12-20T00:00:00.000Z",
      });
    });

    it("refuses saving an edit when the stored payer is no longer in the group", () => {
      const onEditExpense = vi.fn();
      const withMissingPayer: Group = {
        ...group,
        expenses: [
          {
            id: "e1",
            description: "Dinner",
            amountMinor: 900000,
            paidBy: "missing-payer",
            splitBetween: ["p1", "p2"],
            createdAt: "2026-12-20T00:00:00.000Z",
          },
        ],
      };
      renderGroupPage(withMissingPayer, { onEditExpense });

      fireEvent.click(screen.getByRole("button", { name: "Edit Dinner" }));
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      expect(onEditExpense).not.toHaveBeenCalled();
      expect(screen.getByRole("alert").textContent).toBe("Choose who paid for this expense.");
    });

    it("resets amount, payer, and split when cancelling an edit, clears delete errors, and allows switching directly to another row", () => {
      renderGroupPage(withTwo, {
        onDeleteExpense: () => {
          throw new Error("QuotaExceededError");
        },
      });

      fireEvent.click(screen.getByRole("button", { name: "Delete Dinner" }));
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));
      expect(screen.getByRole("alert").textContent).toMatch(/not deleted/);

      fireEvent.click(screen.getByRole("button", { name: "Edit Taxi" }));
      expect(screen.queryAllByRole("alert")).toHaveLength(0);
      expect((screen.getByLabelText("Amount") as HTMLInputElement).value).toBe("1500.50");

      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect((screen.getByLabelText("Amount") as HTMLInputElement).value).toBe("");
      expect(
        (
          within(screen.getByRole("group", { name: "Paid by" })).getByLabelText(
            "Ada",
          ) as HTMLInputElement
        ).checked,
      ).toBe(true);
      const forWhom = screen.getByRole("group", { name: "For whom" });
      for (const name of ["Ada", "Bayo", "Chi"]) {
        expect((within(forWhom).getByLabelText(name) as HTMLInputElement).checked).toBe(true);
      }

      // Switching directly from one row's edit into another replaces the form fields.
      fireEvent.click(screen.getByRole("button", { name: "Edit Dinner" }));
      expect((screen.getByLabelText("Description") as HTMLInputElement).value).toBe("Dinner");
      fireEvent.click(screen.getByRole("button", { name: "Edit Taxi" }));
      expect((screen.getByLabelText("Description") as HTMLInputElement).value).toBe("Taxi");
      expect((screen.getByLabelText("Amount") as HTMLInputElement).value).toBe("1500.50");
    });
  });

  describe("deleting an expense", () => {
    const expense = (id: string, description: string): Expense => ({
      id,
      description,
      amountMinor: 300000,
      paidBy: "p1",
      splitBetween: ["p1", "p2"],
      createdAt: "2026-12-20T00:00:00.000Z",
    });
    const withTwo: Group = {
      ...group,
      expenses: [expense("e1", "Dinner"), expense("e2", "Taxi")],
    };

    it("names the expense in each row's Delete button", () => {
      renderGroupPage(withTwo);
      expect(screen.getByRole("button", { name: "Delete Dinner" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Delete Taxi" })).toBeTruthy();
    });

    it("asks first, in that row only, and moves focus to Cancel", () => {
      const onDeleteExpense = vi.fn();
      renderGroupPage(withTwo, { onDeleteExpense });
      fireEvent.click(screen.getByRole("button", { name: "Delete Taxi" }));

      expect(onDeleteExpense).not.toHaveBeenCalled();
      const confirm = screen.getByRole("group", { name: "Delete this expense?" });
      expect(within(confirm).getByRole("button", { name: "Delete" })).toBeTruthy();
      expect(document.activeElement).toBe(within(confirm).getByRole("button", { name: "Cancel" }));
      expect(screen.queryByRole("button", { name: "Delete Taxi" })).toBeNull();
      expect(screen.getByRole("button", { name: "Delete Dinner" })).toBeTruthy();
    });

    it("asks in only one row at a time", () => {
      renderGroupPage(withTwo);
      fireEvent.click(screen.getByRole("button", { name: "Delete Taxi" }));
      fireEvent.click(screen.getByRole("button", { name: "Delete Dinner" }));

      expect(screen.getAllByText("Delete this expense?")).toHaveLength(1);
      expect(screen.getByRole("button", { name: "Delete Taxi" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Delete Dinner" })).toBeNull();
    });

    it("Cancel deletes nothing and returns focus to the row's Delete button", () => {
      const onDeleteExpense = vi.fn();
      renderGroupPage(withTwo, { onDeleteExpense });
      fireEvent.click(screen.getByRole("button", { name: "Delete Dinner" }));
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

      expect(onDeleteExpense).not.toHaveBeenCalled();
      expect(screen.queryByText("Delete this expense?")).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Delete Dinner" }));
    });

    it("confirming deletes that expense from this group", () => {
      const onDeleteExpense = vi.fn<(groupId: string, expenseId: string) => void>();
      renderGroupPage(withTwo, { onDeleteExpense });
      fireEvent.click(screen.getByRole("button", { name: "Delete Taxi" }));
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));

      expect(onDeleteExpense).toHaveBeenCalledWith("g1", "e2");
      expect(screen.queryByText("Delete this expense?")).toBeNull();
    });

    it("tells the person when the browser refuses to store the deletion", () => {
      renderGroupPage(withTwo, {
        onDeleteExpense: () => {
          throw new Error("QuotaExceededError");
        },
      });
      fireEvent.click(screen.getByRole("button", { name: "Delete Taxi" }));
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));

      expect(screen.getByRole("alert").textContent).toMatch(/not deleted/);
    });

    function deleteTaxi() {
      fireEvent.click(screen.getByRole("button", { name: "Delete Taxi" }));
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    }

    const undoStatus = () =>
      within(screen.getByRole("region", { name: "Expenses" })).getByRole("status");

    it("says what was deleted and puts it back through onAddExpense on Undo", () => {
      const onAddExpense = vi.fn();
      renderGroupPage(withTwo, { onAddExpense });
      expect(undoStatus().textContent).toBe("");
      expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();

      deleteTaxi();
      expect(undoStatus().textContent).toBe("Deleted “Taxi”.");
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));

      expect(onAddExpense).toHaveBeenCalledWith("g1", expense("e2", "Taxi"));
      expect(undoStatus().textContent).toBe("");
      expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Expenses" }));
    });

    it("drops the notice and Undo after ten seconds", () => {
      vi.useFakeTimers();
      try {
        renderGroupPage(withTwo);
        deleteTaxi();

        act(() => vi.advanceTimersByTime(9_999));
        expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
        act(() => vi.advanceTimersByTime(1));
        expect(undoStatus().textContent).toBe("");
        expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it("keeps Undo and says so when the browser refuses to store the restored expense", () => {
      renderGroupPage(withTwo, {
        onAddExpense: () => {
          throw new Error("QuotaExceededError");
        },
      });
      deleteTaxi();
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));

      expect(screen.getByRole("alert").textContent).toMatch(/not put back/);
      expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
    });
  });

  describe("recording a payment", () => {
    const withDinner: Group = {
      ...group,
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

    it("offers Record payment on each settle-up line, named for who pays whom", () => {
      renderGroupPage(withDinner);
      const settle = screen.getByRole("region", { name: "Settle up" });
      expect(
        within(settle)
          .getAllByRole("button", { name: /^Record payment/ })
          .map((button) => [button.getAttribute("aria-label"), button.textContent]),
      ).toEqual([
        ["Record payment: Bayo pays Ada", "Record payment"],
        ["Record payment: Chi pays Ada", "Record payment"],
      ]);
    });

    it("records that line's payment, says so, and moves focus to Settle up", () => {
      const onRecordPayment = vi.fn<(groupId: string, settlement: Settlement) => void>();
      renderGroupPage(withDinner, { onRecordPayment });
      fireEvent.click(screen.getByRole("button", { name: "Record payment: Bayo pays Ada" }));

      expect(onRecordPayment).toHaveBeenCalledTimes(1);
      expect(onRecordPayment.mock.calls[0]?.[0]).toBe("g1");
      expect(onRecordPayment.mock.calls[0]?.[1]).toMatchObject({
        from: "p2",
        to: "p1",
        amountMinor: 300000,
      });
      expect(screen.getByText("Recorded: Bayo paid Ada ₦3,000.00.")).toBeTruthy();
      expect(document.activeElement?.id).toBe("settle-up-heading");
    });

    it("shows the balances, not No expenses yet, when only a recorded payment remains", () => {
      renderGroupPage({
        ...group,
        settlements: [
          {
            id: "s1",
            from: "p2",
            to: "p1",
            amountMinor: 300000,
            date: "2026-12-22",
            createdAt: "2026-12-22T00:00:00.000Z",
          },
        ],
      });
      const balances = screen.getByRole("region", { name: "Balances" });
      expect(within(balances).queryByText("No expenses yet")).toBeNull();
      expect(within(balances).getByText("is owed ₦3,000.00")).toBeTruthy();
    });

    it("says the payment was not recorded when the browser refuses to store it", () => {
      const onRecordPayment = vi.fn(() => {
        throw new Error("QuotaExceededError");
      });
      renderGroupPage(withDinner, { onRecordPayment });
      fireEvent.click(screen.getByRole("button", { name: "Record payment: Bayo pays Ada" }));

      expect(screen.getByRole("alert").textContent).toMatch(/^The payment was not recorded/);
      expect(screen.queryByText(/^Recorded:/)).toBeNull();
    });
  });

  describe("recording all payments", () => {
    const withDinner: Group = {
      ...group,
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

    it("offers no Record all payments when nobody owes anything", () => {
      renderGroupPage(group);
      expect(screen.queryByRole("button", { name: "Record all payments" })).toBeNull();
    });

    it("asks on the page how many payments and how much, focusing Cancel", () => {
      renderGroupPage(withDinner);
      fireEvent.click(screen.getByRole("button", { name: "Record all payments" }));

      const question = screen.getByRole("group", {
        name: "Record 2 payments totalling ₦6,000.00?",
      });
      expect(within(question).getByRole("button", { name: "Record all" })).toBeTruthy();
      expect(document.activeElement).toBe(within(question).getByRole("button", { name: "Cancel" }));
    });

    it("records every payment of the plan at once, says so, and moves focus to Settle up", () => {
      const onRecordPayments = vi.fn<(groupId: string, settlements: Settlement[]) => void>();
      const onRecordPayment = vi.fn();
      renderGroupPage(withDinner, { onRecordPayments, onRecordPayment });
      fireEvent.click(screen.getByRole("button", { name: "Record all payments" }));
      fireEvent.click(screen.getByRole("button", { name: "Record all" }));

      expect(onRecordPayment).not.toHaveBeenCalled();
      expect(onRecordPayments).toHaveBeenCalledTimes(1);
      expect(onRecordPayments.mock.calls[0]?.[0]).toBe("g1");
      expect(
        onRecordPayments.mock.calls[0]?.[1].map(({ from, to, amountMinor }) => ({
          from,
          to,
          amountMinor,
        })),
      ).toEqual([
        { from: "p2", to: "p1", amountMinor: 300000 },
        { from: "p3", to: "p1", amountMinor: 300000 },
      ]);
      expect(screen.getByText("Recorded 2 payments.")).toBeTruthy();
      expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Settle up" }));
    });

    it("records nothing on Cancel and puts focus back on Record all payments", () => {
      const onRecordPayments = vi.fn();
      renderGroupPage(withDinner, { onRecordPayments });
      fireEvent.click(screen.getByRole("button", { name: "Record all payments" }));
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

      expect(onRecordPayments).not.toHaveBeenCalled();
      expect(screen.queryByRole("group", { name: /^Record 2 payments/ })).toBeNull();
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Record all payments" }),
      );
      expect(screen.getAllByTestId("settle-payment")).toHaveLength(2);
    });

    it("says the payments were not recorded when the browser refuses to store them", () => {
      const onRecordPayments = vi.fn(() => {
        throw new Error("QuotaExceededError");
      });
      renderGroupPage(withDinner, { onRecordPayments });
      fireEvent.click(screen.getByRole("button", { name: "Record all payments" }));
      fireEvent.click(screen.getByRole("button", { name: "Record all" }));

      expect(screen.getByRole("alert").textContent).toMatch(/^The payments were not recorded/);
      expect(screen.queryByText(/^Recorded/)).toBeNull();
    });
  });

  describe("Payments", () => {
    const payment = (over: Partial<Settlement>): Settlement => ({
      id: "s1",
      from: "p3",
      to: "p1",
      amountMinor: 100000,
      date: "2026-12-22",
      createdAt: "2026-12-22T09:00:00.000Z",
      ...over,
    });

    function paymentsRegion() {
      return screen.getByRole("region", { name: "Payments" });
    }

    function fillPaymentForm(from: string, to: string, amount: string) {
      const form = within(paymentsRegion()).getByRole("form", { name: "Record a payment" });
      fireEvent.change(within(form).getByLabelText("From"), { target: { value: from } });
      fireEvent.change(within(form).getByLabelText("To"), { target: { value: to } });
      fireEvent.change(within(form).getByLabelText("Payment Amount"), {
        target: { value: amount },
      });
      fireEvent.click(within(form).getByRole("button", { name: "Record a payment" }));
    }

    it("says No payments recorded yet when there are none", () => {
      renderGroupPage(group);
      expect(within(paymentsRegion()).getByText("No payments recorded yet.")).toBeTruthy();
      expect(screen.queryByTestId("payments-list")).toBeNull();
    });

    it("lists recorded payments newest first, each with its date and a delete button", () => {
      renderGroupPage({
        ...group,
        settlements: [
          payment({ id: "old", amountMinor: 50000, date: "2026-12-20" }),
          payment({ id: "new", from: "p2", amountMinor: 300000, date: "2026-12-23" }),
        ],
      });
      const list = screen.getByTestId("payments-list");
      expect(
        within(list)
          .getAllByTestId("payment")
          .map((row) => row.textContent),
      ).toEqual(["Bayo paid Ada ₦3,000.00", "Chi paid Ada ₦500.00"]);
      expect(within(list).getByText("23 Dec 2026")).toBeTruthy();
      expect(
        within(list)
          .getAllByRole("button")
          .map((button) => button.getAttribute("aria-label")),
      ).toEqual(["Delete payment: Bayo paid Ada", "Delete payment: Chi paid Ada"]);
      expect(within(paymentsRegion()).queryByText("No payments recorded yet.")).toBeNull();
    });

    it("records any amount between the two people chosen, and says so", () => {
      const onRecordPayment = vi.fn<(groupId: string, settlement: Settlement) => void>();
      renderGroupPage(group, { onRecordPayment });
      fillPaymentForm("p3", "p1", "1000");

      expect(onRecordPayment).toHaveBeenCalledTimes(1);
      expect(onRecordPayment.mock.calls[0]?.[0]).toBe("g1");
      expect(onRecordPayment.mock.calls[0]?.[1]).toMatchObject({
        from: "p3",
        to: "p1",
        amountMinor: 100000,
      });
      expect(within(paymentsRegion()).getByText("Recorded: Chi paid Ada ₦1,000.00.")).toBeTruthy();
      expect((screen.getByLabelText("Payment Amount") as HTMLInputElement).value).toBe("");
    });

    it("refuses the same person as From and To with recordSettlement's message", () => {
      const onRecordPayment = vi.fn();
      renderGroupPage(group, { onRecordPayment });
      fillPaymentForm("p3", "p3", "1000");

      expect(onRecordPayment).not.toHaveBeenCalled();
      const alert = within(paymentsRegion()).getByRole("alert");
      expect(alert.textContent).toBe("Choose two different people.");
      expect(screen.getByLabelText("From").getAttribute("aria-describedby")).toBe(alert.id);
    });

    it("refuses an amount that is empty or not a number with amountProblem's message", () => {
      const onRecordPayment = vi.fn();
      renderGroupPage(group, { onRecordPayment });
      for (const amount of ["", "abc", "0", "12.505"]) {
        fillPaymentForm("p3", "p1", amount);
        expect(within(paymentsRegion()).getByRole("alert").textContent).toBe(amountProblem(amount));
      }
      expect(onRecordPayment).not.toHaveBeenCalled();
    });

    it("says the payment was not recorded when the browser refuses to store it", () => {
      const onRecordPayment = vi.fn(() => {
        throw new Error("QuotaExceededError");
      });
      renderGroupPage(group, { onRecordPayment });
      fillPaymentForm("p3", "p1", "1000");

      expect(within(paymentsRegion()).getByRole("alert").textContent).toMatch(
        /^The payment was not recorded/,
      );
      expect(screen.queryByText(/^Recorded:/)).toBeNull();
    });

    it("deletes a payment, says so, and moves focus to Payments", () => {
      const onDeletePayment = vi.fn<(groupId: string, settlementId: string) => void>();
      renderGroupPage({ ...group, settlements: [payment({})] }, { onDeletePayment });
      fireEvent.click(screen.getByRole("button", { name: "Delete payment: Chi paid Ada" }));

      expect(onDeletePayment).toHaveBeenCalledWith("g1", "s1");
      expect(within(paymentsRegion()).getByText("Deleted: Chi paid Ada ₦1,000.00.")).toBeTruthy();
      expect(document.activeElement?.id).toBe("payments-heading");
    });

    it("says the payment was not deleted when the browser refuses to store the change", () => {
      const onDeletePayment = vi.fn(() => {
        throw new Error("QuotaExceededError");
      });
      renderGroupPage({ ...group, settlements: [payment({})] }, { onDeletePayment });
      fireEvent.click(screen.getByRole("button", { name: "Delete payment: Chi paid Ada" }));

      expect(within(paymentsRegion()).getByRole("alert").textContent).toMatch(
        /^The payment was not deleted/,
      );
      expect(screen.queryByText(/^Deleted:/)).toBeNull();
    });
  });

  describe("Copy summary", () => {
    // Settle up's own status line: the Expenses section has one too, for Undo.
    const copyStatus = () =>
      within(screen.getByRole("region", { name: "Settle up" })).getByRole("status");
    const withDinner: Group = {
      ...group,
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

    function stubClipboard(clipboard: Partial<Clipboard> | undefined) {
      vi.stubGlobal("navigator", { ...navigator, clipboard });
    }

    async function pressCopy() {
      const settleUp = screen.getByRole("region", { name: "Settle up" });
      await act(async () => {
        fireEvent.click(within(settleUp).getByRole("button", { name: "Copy summary" }));
      });
    }

    it("is not offered while the group has no expenses", () => {
      renderGroupPage(group);
      expect(screen.queryByRole("button", { name: "Copy summary" })).toBeNull();
    });

    it("writes the group summary to the clipboard and says Summary copied", async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      stubClipboard({ writeText });
      renderGroupPage(withDinner);

      expect(copyStatus().textContent).toBe("");
      await pressCopy();

      expect(writeText).toHaveBeenCalledWith(groupSummary(withDinner));
      expect(copyStatus().textContent).toBe("Summary copied");
      expect(screen.queryByLabelText("Summary")).toBeNull();
    });

    it("drops Summary copied once the group changes", async () => {
      stubClipboard({ writeText: vi.fn().mockResolvedValue(undefined) });
      const { rerender } = renderGroupPage(withDinner);
      await pressCopy();
      expect(copyStatus().textContent).toBe("Summary copied");

      const withTaxi: Group = {
        ...withDinner,
        expenses: [
          ...withDinner.expenses,
          {
            id: "e2",
            description: "Taxi",
            amountMinor: 300000,
            paidBy: "p2",
            splitBetween: ["p1", "p2"],
            createdAt: "2026-12-20T00:01:00.000Z",
          },
        ],
      };
      rerender(
        <GroupPage
          group={withTaxi}
          onAddExpense={vi.fn()}
          onEditExpense={vi.fn()}
          onDeleteExpense={vi.fn()}
          onRecordPayment={vi.fn()}
          onRecordPayments={vi.fn()}
          onDeletePayment={vi.fn()}
          onDeleteGroup={vi.fn()}
        />,
      );
      expect(copyStatus().textContent).toBe("");
    });

    it("shows the summary in a read-only text box when the clipboard write fails", async () => {
      stubClipboard({ writeText: vi.fn().mockRejectedValue(new Error("denied")) });
      renderGroupPage(withDinner);
      await pressCopy();

      const box = screen.getByLabelText("Summary") as HTMLTextAreaElement;
      expect(box.tagName).toBe("TEXTAREA");
      expect(box.readOnly).toBe(true);
      expect(box.value).toBe(groupSummary(withDinner));
      expect(copyStatus().textContent).toMatch(/copy it yourself/);
    });

    it("shows the summary in a read-only text box when there is no clipboard", async () => {
      stubClipboard(undefined);
      renderGroupPage(withDinner);
      await pressCopy();

      const box = screen.getByLabelText("Summary") as HTMLTextAreaElement;
      expect(box.readOnly).toBe(true);
      expect(box.value).toBe(groupSummary(withDinner));
    });

    it("hides the fallback text box after a later copy succeeds", async () => {
      const writeText = vi.fn().mockRejectedValueOnce(new Error("denied"));
      writeText.mockResolvedValue(undefined);
      stubClipboard({ writeText });
      renderGroupPage(withDinner);

      await pressCopy();
      expect(screen.getByLabelText("Summary")).toBeTruthy();

      await pressCopy();
      expect(screen.queryByLabelText("Summary")).toBeNull();
      expect(copyStatus().textContent).toBe("Summary copied");
    });
  });

  describe("deleting the group", () => {
    const expense = (id: string, description: string): Expense => ({
      id,
      description,
      amountMinor: 300000,
      paidBy: "p1",
      splitBetween: ["p1", "p2"],
      createdAt: "2026-12-20T00:00:00.000Z",
    });

    function askToDeleteGroup() {
      const dangerZone = screen.getByRole("region", { name: "Danger zone" });
      fireEvent.click(within(dangerZone).getByRole("button", { name: "Delete group" }));
      return dangerZone;
    }

    it("offers Delete group in a Danger zone section at the bottom of the page", () => {
      renderGroupPage(group);
      const regions = screen.getAllByRole("region");
      const dangerZone = regions[regions.length - 1]!;
      expect(within(dangerZone).getByRole("heading", { name: "Danger zone" })).toBeTruthy();
      expect(within(dangerZone).getByRole("button", { name: "Delete group" })).toBeTruthy();
    });

    it("names the group and how many expenses go with it before deleting", () => {
      const withTwo: Group = {
        ...group,
        expenses: [expense("e1", "Dinner"), expense("e2", "Taxi")],
      };
      renderGroupPage(withTwo);
      askToDeleteGroup();
      expect(
        screen.getByRole("group", {
          name: "Delete Lagos trip and its 2 expenses? This can't be undone.",
        }),
      ).toBeTruthy();
    });

    it("says 1 expense for one expense", () => {
      renderGroupPage({ ...group, expenses: [expense("e1", "Dinner")] });
      askToDeleteGroup();
      expect(
        screen.getByText("Delete Lagos trip and its 1 expense? This can't be undone."),
      ).toBeTruthy();
    });

    it("leaves out the expenses when there are none", () => {
      renderGroupPage(group);
      askToDeleteGroup();
      expect(screen.getByText("Delete Lagos trip? This can't be undone.")).toBeTruthy();
    });

    it("deletes only after confirming", () => {
      const onDeleteGroup = vi.fn();
      renderGroupPage(group, { onDeleteGroup });
      askToDeleteGroup();
      expect(onDeleteGroup).not.toHaveBeenCalled();

      const confirm = screen.getByRole("group", { name: /^Delete Lagos trip/ });
      fireEvent.click(within(confirm).getByRole("button", { name: "Delete group" }));
      expect(onDeleteGroup).toHaveBeenCalledWith("g1");
    });

    it("keeps the group on Cancel and returns focus to Delete group", () => {
      const onDeleteGroup = vi.fn();
      renderGroupPage(group, { onDeleteGroup });
      askToDeleteGroup();
      expect(document.activeElement?.textContent).toBe("Cancel");

      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(onDeleteGroup).not.toHaveBeenCalled();
      expect(screen.queryByRole("group", { name: /^Delete Lagos trip/ })).toBeNull();
      expect(document.activeElement?.textContent).toBe("Delete group");
    });

    it("says what to do when the browser refuses to store the deletion", () => {
      renderGroupPage(group, {
        onDeleteGroup: () => {
          throw new Error("QuotaExceededError");
        },
      });
      const dangerZone = askToDeleteGroup();
      fireEvent.click(within(dangerZone).getByRole("button", { name: "Delete group" }));
      expect(within(dangerZone).getByRole("alert").textContent).toMatch(
        /group was not deleted.*delete it again/,
      );
    });
  });

  describe("kept draft", () => {
    const taxi: Expense = {
      id: "e1",
      description: "Taxi",
      amountMinor: 300000,
      paidBy: "p2",
      splitBetween: ["p1", "p2"],
      createdAt: "2026-12-20T00:00:00.000Z",
    };

    it("reopens with the expense typed before leaving, and the note", () => {
      const first = renderGroupPage(group);
      fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Dinner" } });
      fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "9000" } });
      first.unmount();

      renderGroupPage(group);
      expect((screen.getByLabelText("Description") as HTMLInputElement).value).toBe("Dinner");
      expect((screen.getByLabelText("Amount") as HTMLInputElement).value).toBe("9000");
      expect(screen.getByText("We kept the expense you started.")).toBeTruthy();
    });

    it("shows no note for a form left as it opened", () => {
      renderGroupPage(group).unmount();
      renderGroupPage(group);
      expect(screen.queryByText("We kept the expense you started.")).toBeNull();
    });

    it("does not keep an expense being edited", () => {
      const first = renderGroupPage({ ...group, expenses: [taxi] });
      fireEvent.click(screen.getByRole("button", { name: "Edit Taxi" }));
      fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Cab" } });
      first.unmount();

      renderGroupPage({ ...group, expenses: [taxi] });
      expect((screen.getByLabelText("Description") as HTMLInputElement).value).toBe("");
      expect(screen.queryByText("We kept the expense you started.")).toBeNull();
    });

    it("leaves out anyone removed from the group since", () => {
      const first = renderGroupPage(group);
      fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Dinner" } });
      fireEvent.click(within(screen.getByRole("group", { name: "Paid by" })).getByLabelText("Chi"));
      first.unmount();

      renderGroupPage({ ...group, people: group.people.slice(0, 2) });
      const paidBy = within(screen.getByRole("group", { name: "Paid by" }));
      expect((paidBy.getByLabelText("Ada") as HTMLInputElement).checked).toBe(true);
      expect(screen.getByText("We kept the expense you started.")).toBeTruthy();
    });
  });
});
