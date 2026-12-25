import type { Expense, Group } from "./groups";
import { formatMoney, parseMoney } from "./money";

export type SplitMode = "equal" | "exact";

/** What a person filled in on the add-expense form, before it is checked. */
export type ExpenseDraft = {
  description: string;
  amount: string;
  paidBy: string;
  splitBetween: string[];
  /** "equal" shares the amount evenly; "exact" uses `exactAmounts`. */
  splitMode: SplitMode;
  /** Person id → the part typed for them. Only read for people in `splitBetween`. */
  exactAmounts: Record<string, string>;
};

/** What an expense is checked against: who is in the group, and its currency. */
export type ExpenseContext = Pick<Group, "people" | "currency">;

/** One message per field that needs fixing, saying what to do about it. */
export type ExpenseDraftErrors = {
  description?: string;
  amount?: string;
  paidBy?: string;
  splitBetween?: string;
  exactAmounts?: string;
};

export type CreateExpenseResult =
  { ok: true; expense: Expense } | { ok: false; errors: ExpenseDraftErrors };

type ValidatedDraft =
  | {
      ok: true;
      fields: {
        description: string;
        amountMinor: number;
        paidBy: string;
        splitBetween: string[];
        shares?: Record<string, number>;
      };
    }
  | { ok: false; errors: ExpenseDraftErrors };

/**
 * Checks an expense draft against the group's people and normalizes its fields.
 *
 * `splitBetween` is normalized to the group's person order so tie-breaking in
 * `splitEqually` stays predictable regardless of the order boxes were clicked.
 *
 * In "exact" mode every person ticked under For whom needs a positive part, and
 * the parts must add up to the amount, so no minor unit is created or lost.
 * Parts typed for people who are no longer ticked are ignored.
 */
function validateExpenseDraft(draft: ExpenseDraft, group: ExpenseContext): ValidatedDraft {
  const { people, currency } = group;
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

  let shares: Record<string, number> | undefined;
  if (draft.splitMode === "exact" && splitBetween.length > 0) {
    const parts: Record<string, number> = {};
    for (const id of splitBetween) {
      const part = parseMoney(draft.exactAmounts[id] ?? "");
      if (part === null) {
        const name = people.find((person) => person.id === id)?.name ?? "this person";
        errors.exactAmounts = `Enter ${name}'s part, such as 3000, or untick them under For whom.`;
        break;
      }
      parts[id] = part;
    }
    if (!errors.exactAmounts && amountMinor !== null) {
      const assigned = Object.values(parts).reduce((total, part) => total + part, 0);
      if (assigned !== amountMinor) {
        errors.exactAmounts =
          `The amounts add up to ${formatMoney(assigned, currency)}, ` +
          `not ${formatMoney(amountMinor, currency)}.`;
      }
    }
    shares = parts;
  }

  if (
    errors.description ||
    errors.amount ||
    errors.paidBy ||
    errors.splitBetween ||
    errors.exactAmounts
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    fields: {
      description,
      amountMinor: amountMinor!,
      paidBy: draft.paidBy,
      splitBetween,
      ...(shares ? { shares } : {}),
    },
  };
}

/**
 * Checks an expense draft against the group's people and builds a validated Expense.
 *
 * `splitBetween` is normalized to the group's person order so tie-breaking in
 * `splitEqually` stays predictable regardless of the order boxes were clicked.
 */
export function createExpense(
  draft: ExpenseDraft,
  group: ExpenseContext,
  newId: () => string,
  now: () => string = () => new Date().toISOString(),
): CreateExpenseResult {
  const validated = validateExpenseDraft(draft, group);
  if (!validated.ok) return validated;

  return {
    ok: true,
    expense: {
      id: newId(),
      ...validated.fields,
      createdAt: now(),
    },
  };
}

/**
 * Checks an expense draft against the group's people and returns an updated Expense
 * preserving `existing.id` and `existing.createdAt`. Switching an exact split
 * back to "equal" drops its `shares`.
 */
export function updateExpense(
  draft: ExpenseDraft,
  existing: Expense,
  group: ExpenseContext,
): CreateExpenseResult {
  const validated = validateExpenseDraft(draft, group);
  if (!validated.ok) return validated;

  return {
    ok: true,
    expense: {
      id: existing.id,
      ...validated.fields,
      createdAt: existing.createdAt,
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
