// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Expense, Group } from "../lib/groups";
import { GroupPage } from "./GroupPage";

afterEach(cleanup);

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

describe("GroupPage", () => {
  it("shows Group not found with a link home when group is missing", () => {
    render(<GroupPage group={undefined} onAddExpense={vi.fn()} />);
    expect(screen.getByRole("heading", { level: 1, name: "Group not found" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "All groups" }).getAttribute("href")).toBe("#/");
  });

  it("shows an empty state when the group has no expenses yet", () => {
    render(<GroupPage group={group} onAddExpense={vi.fn()} />);
    expect(screen.getByTestId("expenses-empty")).toBeTruthy();
  });

  it("says No expenses yet in the Balances section instead of listing zeros", () => {
    render(<GroupPage group={group} onAddExpense={vi.fn()} />);
    const balances = screen.getByRole("region", { name: "Balances" });
    expect(within(balances).getByText("No expenses yet")).toBeTruthy();
    expect(within(balances).queryByRole("listitem")).toBeNull();
  });

  it("shows Everyone is settled up in Settle up when all balances are zero", () => {
    render(<GroupPage group={group} onAddExpense={vi.fn()} />);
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
    render(<GroupPage group={selfPaid} onAddExpense={vi.fn()} />);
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
    render(<GroupPage group={cancelling} onAddExpense={vi.fn()} />);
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

    render(<GroupPage group={withExpenses} onAddExpense={vi.fn()} />);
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
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Chi pays Ada ₦3,000.00", "Bayo pays Ada ₦1,500.00"]);
    expect(
      Boolean(balances.compareDocumentPosition(settle) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);
  });

  it("submits a valid expense and resets the form", () => {
    const onAddExpense = vi.fn<(groupId: string, expense: Expense) => void>();
    render(<GroupPage group={group} onAddExpense={onAddExpense} />);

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

    render(<GroupPage group={withExpenses} onAddExpense={vi.fn()} />);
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

    render(<GroupPage group={withUnknown} onAddExpense={vi.fn()} />);
    const list = screen.getByTestId("expenses-list");
    expect(within(list).getByText("Someone")).toBeTruthy();
    expect(within(list).getByText("for unknown people")).toBeTruthy();
  });

  it("refuses invalid drafts, says what to fix, and focuses the first invalid field", () => {
    const onAddExpense = vi.fn();
    render(<GroupPage group={group} onAddExpense={onAddExpense} />);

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
      "Enter a positive amount, such as 9000 or 12.50.",
      "Select at least one person under For whom.",
    ]);
    expect(document.activeElement).toBe(screen.getByLabelText("Description"));
  });

  it("focuses the amount field when description is valid but amount is invalid", () => {
    const onAddExpense = vi.fn();
    render(<GroupPage group={group} onAddExpense={onAddExpense} />);

    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Dinner" } });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Add expense" }));

    expect(onAddExpense).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toMatch(/positive amount/i);
    expect(document.activeElement).toBe(screen.getByLabelText("Amount"));
  });

  it("tells the person when the browser refuses to store the expense", () => {
    render(
      <GroupPage
        group={group}
        onAddExpense={() => {
          throw new Error("QuotaExceededError");
        }}
      />,
    );
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Dinner" } });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "9000" } });
    fireEvent.click(screen.getByRole("button", { name: "Add expense" }));

    expect(screen.getByRole("alert").textContent).toMatch(/not saved/);
  });
});
