import { expenseCategory, isCategory, type Category } from "./categories";
import { isCalendarDate } from "./dates";
import { NOTE_MAX_LENGTH, type Expense, type Group } from "./groups";
import { amountProblem, formatMoney, formatMoneyInput, parseMoney } from "./money";
import { splitByWeights } from "./split";

export type SplitMode = "equal" | "exact" | "shares" | "percent";

/** What a person filled in on the add-expense form, before it is checked. */
export type ExpenseDraft = {
  description: string;
  amount: string;
  /** The day it was spent, `YYYY-MM-DD`, as the date input gives it. */
  date: string;
  /** One of `CATEGORIES`, as the category choice gives it. */
  category: string;
  /** Free text, as typed; may be empty. */
  note: string;
  paidBy: string;
  splitBetween: string[];
  /**
   * "equal" shares the amount evenly; "exact" uses `exactAmounts`; "shares" and
   * "percent" divide the amount in proportion to `weights`.
   */
  splitMode: SplitMode;
  /** Person id → the part typed for them. Only read for people in `splitBetween`. */
  exactAmounts: Record<string, string>;
  /**
   * Person id → the shares ("shares") or percentage ("percent") typed for them.
   * Only read for people in `splitBetween`.
   */
  weights: Record<string, string>;
};

/** What an expense is checked against: who is in the group, and its currency. */
export type ExpenseContext = Pick<Group, "people" | "currency">;

/** One message per field that needs fixing, saying what to do about it. */
export type ExpenseDraftErrors = {
  description?: string;
  amount?: string;
  date?: string;
  category?: string;
  note?: string;
  paidBy?: string;
  splitBetween?: string;
  exactAmounts?: string;
  weights?: string;
};

export type CreateExpenseResult =
  { ok: true; expense: Expense } | { ok: false; errors: ExpenseDraftErrors };

const SHARES_ERROR = "Give each person a whole number of shares, at least one in total.";

const WHOLE_NUMBER = /^\d+$/;

/** A typed number of shares (a whole number, zero or more), or null if it is not one. */
export function parseShares(input: string): number | null {
  const typed = input.trim();
  if (!WHOLE_NUMBER.test(typed)) return null;
  const shares = Number(typed);
  return Number.isSafeInteger(shares) ? shares : null;
}

// A percentage with at most two decimals, such as 25 or 33.33.
const PERCENTAGE = /^(\d+)(?:\.(\d{1,2}))?$/;

/** A typed percentage in hundredths of a percent (25 → 2500), or null if it is not one. */
export function parsePercentage(input: string): number | null {
  const match = PERCENTAGE.exec(input.trim());
  if (!match) return null;
  const hundredths = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(hundredths) ? hundredths : null;
}

/** Hundredths of a percent as a person would write it: 9000 → "90", 9950 → "99.5". */
export function formatPercentage(hundredths: number): string {
  const whole = Math.floor(hundredths / 100);
  const fraction = String(hundredths % 100)
    .padStart(2, "0")
    .replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : String(whole);
}

/**
 * Reads the weights typed for `splitBetween` in "shares" or "percent" mode, as
 * whole numbers for `splitByWeights` (percentages in hundredths), or the
 * message saying what to fix.
 */
function parseWeights(
  draft: ExpenseDraft,
  splitBetween: string[],
  people: ExpenseContext["people"],
): { ok: true; weights: [string, number][] } | { ok: false; error: string } {
  const weights: [string, number][] = [];
  for (const id of splitBetween) {
    const typed = draft.weights[id] ?? "";
    if (draft.splitMode === "shares") {
      const shares = parseShares(typed);
      if (shares === null) return { ok: false, error: SHARES_ERROR };
      weights.push([id, shares]);
    } else {
      const hundredths = parsePercentage(typed);
      if (hundredths === null) {
        const name = people.find((person) => person.id === id)?.name ?? "this person";
        return {
          ok: false,
          error: `Enter ${name}'s percentage, such as 25, or untick them under For whom.`,
        };
      }
      weights.push([id, hundredths]);
    }
  }

  const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
  if (draft.splitMode === "shares" && total === 0) return { ok: false, error: SHARES_ERROR };
  if (draft.splitMode === "percent" && total !== 10000) {
    return { ok: false, error: `The percentages add up to ${formatPercentage(total)}%, not 100%.` };
  }
  return { ok: true, weights };
}

type ValidatedDraft =
  | {
      ok: true;
      fields: {
        description: string;
        amountMinor: number;
        paidBy: string;
        splitBetween: string[];
        shares?: Record<string, number>;
        date: string;
        category: Category;
        note?: string;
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
 *
 * In "shares" mode every ticked person needs a whole number of shares, at least
 * one in total; in "percent" mode their percentages must add up to 100. Either
 * way the amount is divided by `splitBetween` and stored as `shares`.
 *
 * The note is trimmed and left out altogether when nothing is left, so an
 * expense never carries an empty one.
 */
function validateExpenseDraft(draft: ExpenseDraft, group: ExpenseContext): ValidatedDraft {
  const { people, currency } = group;
  const errors: ExpenseDraftErrors = {};

  const description = draft.description.trim();
  if (!description) {
    errors.description = "Say what the expense was for.";
  }

  // `amountProblem` finds a problem exactly when `parseMoney` refuses the amount.
  const amountMinor = parseMoney(draft.amount);
  const amountError = amountProblem(draft.amount);
  if (amountError) {
    errors.amount = amountError;
  }

  if (!isCalendarDate(draft.date)) {
    errors.date = "Choose the date this was spent.";
  }

  const category = isCategory(draft.category) ? draft.category : null;
  if (category === null) {
    errors.category = "Choose a category from the list.";
  }

  const note = draft.note.trim();
  if (note.length > NOTE_MAX_LENGTH) {
    errors.note = `Keep the note to ${NOTE_MAX_LENGTH} characters.`;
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

  if ((draft.splitMode === "shares" || draft.splitMode === "percent") && splitBetween.length > 0) {
    const parsed = parseWeights(draft, splitBetween, people);
    if (!parsed.ok) {
      errors.weights = parsed.error;
    } else if (amountMinor !== null) {
      shares = Object.fromEntries(splitByWeights(amountMinor, parsed.weights));
    }
  }

  if (
    errors.description ||
    errors.amount ||
    errors.date ||
    errors.category ||
    errors.note ||
    errors.paidBy ||
    errors.splitBetween ||
    errors.exactAmounts ||
    errors.weights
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
      date: draft.date,
      category: category!,
      ...(note ? { note } : {}),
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
 * preserving `existing.id` and `existing.createdAt`. Switching an exact or
 * weighted split back to "equal" drops its `shares`, and clearing the note
 * drops `note`.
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
 * The add form filled in from a saved expense, so the same costs can be entered
 * again without typing them: the form values editing shows for it, dated `today`.
 *
 * An expense with `shares` comes back as an "exact" split of those parts, the
 * way editing shows it, so a split by shares or percent repeats the same parts.
 * Passing the result to `createExpense` makes a new expense; `expense` is not changed.
 */
export function draftFromExpense(expense: Expense, today: string): ExpenseDraft {
  return {
    description: expense.description,
    amount: formatMoneyInput(expense.amountMinor),
    date: today,
    category: expenseCategory(expense),
    note: expense.note ?? "",
    paidBy: expense.paidBy,
    splitBetween: [...expense.splitBetween],
    splitMode: expense.shares ? "exact" : "equal",
    exactAmounts: Object.fromEntries(
      Object.entries(expense.shares ?? {}).map(([id, part]) => [id, formatMoneyInput(part)]),
    ),
    weights: {},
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

/**
 * Returns a new group with a deleted expense added back, leaving the input as it was.
 *
 * It goes first, where a new expense goes; the list sorts by date anyway. When
 * an expense with the same id is already there (Undo pressed twice, or in two
 * tabs), the group is returned unchanged (the same object), so it is never
 * counted twice.
 */
export function restoreExpense(group: Group, expense: Expense): Group {
  if (group.expenses.some((existing) => existing.id === expense.id)) return group;
  return { ...group, expenses: [expense, ...group.expenses] };
}

/**
 * The day an expense was spent, `YYYY-MM-DD`. An expense saved before dates
 * existed has none, so it falls back to the day it was entered: the date part
 * of `createdAt`, which is in UTC.
 */
export function expenseDate(expense: Expense): string {
  return expense.date ?? expense.createdAt.slice(0, 10);
}

/**
 * The expenses as the list shows them: the most recent day first and, within a
 * day, the one entered last first. A new array; the one passed in is not changed.
 */
export function sortExpenses(expenses: Expense[]): Expense[] {
  // Both are ISO 8601, so comparing the text compares the dates.
  const newestFirst = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0);
  return [...expenses].sort(
    (a, b) => newestFirst(expenseDate(a), expenseDate(b)) || newestFirst(a.createdAt, b.createdAt),
  );
}

/** What the expense list is narrowed to: text to look for, and one category or all of them. */
export type ExpenseFilter = {
  query: string;
  category: Category | "all";
  /** A person id: keep only what they paid or have a part in. */
  person: string | "all";
};

/**
 * The expenses that match `filter`, in the order they were given. An expense
 * matches when its description or note contains the query, ignoring case and
 * the spaces around the query, it is in the chosen category (an expense saved
 * before categories existed counts as "Other"), and the chosen person paid it
 * or is in its split. An empty query with "all" for both keeps everything. A
 * new array; the one passed in is not changed.
 */
export function filterExpenses(expenses: Expense[], filter: ExpenseFilter): Expense[] {
  const query = filter.query.trim().toLowerCase();
  return expenses.filter(
    (expense) =>
      (filter.category === "all" || expenseCategory(expense) === filter.category) &&
      (filter.person === "all" ||
        expense.paidBy === filter.person ||
        expense.splitBetween.includes(filter.person)) &&
      (!query ||
        expense.description.toLowerCase().includes(query) ||
        (expense.note ?? "").toLowerCase().includes(query)),
  );
}
