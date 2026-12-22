import type { Expense, Group, Person } from "./groups";
import { parseMoney } from "./money";

/** What a person filled in on the add-expense form, before it is checked. */
export type ExpenseDraft = {
  description: string;
  amount: string;
  paidBy: string;
  splitBetween: string[];
};

/** One message per field that needs fixing, saying what to do about it. */
export type ExpenseDraftErrors = {
  description?: string;
  amount?: string;
  paidBy?: string;
  splitBetween?: string;
};

export type CreateExpenseResult =
  { ok: true; expense: Expense } | { ok: false; errors: ExpenseDraftErrors };

/**
 * Checks an expense draft against the group's people and builds a validated Expense.
 *
 * `splitBetween` is normalized to the group's person order so tie-breaking in
 * `splitEqually` stays predictable regardless of the order boxes were clicked.
 */
export function createExpense(
  draft: ExpenseDraft,
  people: readonly Person[],
  newId: () => string,
  now: () => string = () => new Date().toISOString(),
): CreateExpenseResult {
  const errors: ExpenseDraftErrors = {};

  const description = draft.description.trim();
  if (!description) {
    errors.description = "Say what the expense was for.";
  }

  const amountMinor = parseMoney(draft.amount);
  if (amountMinor === null) {
    errors.amount = "Enter a positive amount, such as 9000 or 12.50.";
  }

  const validIds = new Set(people.map((person) => person.id));
  if (!validIds.has(draft.paidBy)) {
    errors.paidBy = "Choose who paid for this expense.";
  }

  const selectedIds = new Set(draft.splitBetween);
  const splitBetween = people.map((person) => person.id).filter((id) => selectedIds.has(id));
  if (splitBetween.length === 0) {
    errors.splitBetween = "Select at least one person under For whom.";
  }

  if (errors.description || errors.amount || errors.paidBy || errors.splitBetween) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    expense: {
      id: newId(),
      description,
      amountMinor: amountMinor!,
      paidBy: draft.paidBy,
      splitBetween,
      createdAt: now(),
    },
  };
}

/**
 * Returns a new group without the expense with this id, leaving the input as it was.
 *
 * An unknown id returns the group unchanged (the same object), so deleting an
 * expense another tab already removed is harmless rather than an error.
 */
export function removeExpense(group: Group, expenseId: string): Group {
  if (!group.expenses.some((expense) => expense.id === expenseId)) return group;
  return { ...group, expenses: group.expenses.filter((expense) => expense.id !== expenseId) };
}
