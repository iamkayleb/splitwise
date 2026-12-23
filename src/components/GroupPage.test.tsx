// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Expense, Group } from "../lib/groups";
import { groupSummary } from "../lib/summary";
import { GroupPage } from "./GroupPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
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
    onDeleteGroup?: (groupId: string) => void;
  } = {},
) {
  return render(
    <GroupPage
      group={targetGroup}
      onAddExpense={handlers.onAddExpense ?? vi.fn()}
      onEditExpense={handlers.onEditExpense ?? vi.fn()}
      onDeleteExpense={handlers.onDeleteExpense ?? vi.fn()}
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
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Chi pays Ada ₦3,000.00", "Bayo pays Ada ₦1,500.00"]);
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
      "Enter a positive amount, such as 9000 or 12.50.",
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
    expect(screen.getByRole("alert").textContent).toMatch(/positive amount/i);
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
  });

  describe("Copy summary", () => {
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

      expect(screen.getByRole("status").textContent).toBe("");
      await pressCopy();

      expect(writeText).toHaveBeenCalledWith(groupSummary(withDinner));
      expect(screen.getByRole("status").textContent).toBe("Summary copied");
      expect(screen.queryByLabelText("Summary")).toBeNull();
    });

    it("drops Summary copied once the group changes", async () => {
      stubClipboard({ writeText: vi.fn().mockResolvedValue(undefined) });
      const { rerender } = renderGroupPage(withDinner);
      await pressCopy();
      expect(screen.getByRole("status").textContent).toBe("Summary copied");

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
          onDeleteGroup={vi.fn()}
        />,
      );
      expect(screen.getByRole("status").textContent).toBe("");
    });

    it("shows the summary in a read-only text box when the clipboard write fails", async () => {
      stubClipboard({ writeText: vi.fn().mockRejectedValue(new Error("denied")) });
      renderGroupPage(withDinner);
      await pressCopy();

      const box = screen.getByLabelText("Summary") as HTMLTextAreaElement;
      expect(box.tagName).toBe("TEXTAREA");
      expect(box.readOnly).toBe(true);
      expect(box.value).toBe(groupSummary(withDinner));
      expect(screen.getByRole("status").textContent).toMatch(/copy it yourself/);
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
      expect(screen.getByRole("status").textContent).toBe("Summary copied");
    });
  });

  describe("Danger zone and deleting the group", () => {
    const expense = (id: string, description: string): Expense => ({
      id,
      description,
      amountMinor: 300000,
      paidBy: "p1",
      splitBetween: ["p1", "p2"],
      createdAt: "2026-12-20T00:00:00.000Z",
    });

    it("renders a Danger zone section at the bottom with a Delete group button", () => {
      renderGroupPage(group);
      const danger = screen.getByRole("region", { name: "Danger zone" });
      const expenses = screen.getByRole("region", { name: "Expenses" });
      expect(
        Boolean(expenses.compareDocumentPosition(danger) & Node.DOCUMENT_POSITION_FOLLOWING),
      ).toBe(true);
      expect(within(danger).getByRole("button", { name: "Delete group" })).toBeTruthy();
    });

    it("asks to confirm without mentioning expenses when there are none, and focuses Cancel", () => {
      const onDeleteGroup = vi.fn();
      renderGroupPage(group, { onDeleteGroup });

      fireEvent.click(screen.getByRole("button", { name: "Delete group" }));

      expect(onDeleteGroup).not.toHaveBeenCalled();
      const confirm = screen.getByRole("group", {
        name: "Delete Lagos trip? This can't be undone.",
      });
      expect(within(confirm).getByRole("button", { name: "Delete group" })).toBeTruthy();
      expect(document.activeElement).toBe(within(confirm).getByRole("button", { name: "Cancel" }));
    });

    it('uses "1 expense" when there is one expense', () => {
      renderGroupPage({ ...group, expenses: [expense("e1", "Dinner")] });
      fireEvent.click(screen.getByRole("button", { name: "Delete group" }));
      expect(
        screen.getByRole("group", {
          name: "Delete Lagos trip and its 1 expense? This can't be undone.",
        }),
      ).toBeTruthy();
    });

    it('uses "2 expenses" when there are two expenses', () => {
      renderGroupPage({
        ...group,
        expenses: [expense("e1", "Dinner"), expense("e2", "Taxi")],
      });
      fireEvent.click(screen.getByRole("button", { name: "Delete group" }));
      expect(
        screen.getByRole("group", {
          name: "Delete Lagos trip and its 2 expenses? This can't be undone.",
        }),
      ).toBeTruthy();
    });

    it("Cancel deletes nothing and returns focus to Delete group", () => {
      const onDeleteGroup = vi.fn();
      renderGroupPage(group, { onDeleteGroup });

      fireEvent.click(screen.getByRole("button", { name: "Delete group" }));
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

      expect(onDeleteGroup).not.toHaveBeenCalled();
      expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Delete group" }));
    });

    it("confirming calls onDeleteGroup with the group id", () => {
      const onDeleteGroup = vi.fn<(groupId: string) => void>();
      renderGroupPage(group, { onDeleteGroup });

      fireEvent.click(screen.getByRole("button", { name: "Delete group" }));
      fireEvent.click(screen.getByRole("button", { name: "Delete group" }));

      expect(onDeleteGroup).toHaveBeenCalledTimes(1);
      expect(onDeleteGroup).toHaveBeenCalledWith("g1");
    });

    it("tells the person when the browser refuses to store the deletion", () => {
      renderGroupPage(group, {
        onDeleteGroup: () => {
          throw new Error("QuotaExceededError");
        },
      });

      fireEvent.click(screen.getByRole("button", { name: "Delete group" }));
      fireEvent.click(screen.getByRole("button", { name: "Delete group" }));

      expect(screen.getByRole("alert").textContent).toMatch(/not deleted/);
    });
  });
});
