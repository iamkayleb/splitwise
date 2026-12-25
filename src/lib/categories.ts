import type { Expense } from "./groups";

/**
 * What an expense was for, from a fixed list, in the order the form offers them.
 * "Other" is last and is the default, so a person who skips the choice is never
 * stopped by it.
 */
export const CATEGORIES = [
  "Food and drink",
  "Transport",
  "Accommodation",
  "Groceries",
  "Activities",
  "Other",
] as const;

export type Category = (typeof CATEGORIES)[number];

/** The category given when none was chosen, and for expenses saved before categories existed. */
export const DEFAULT_CATEGORY: Category = "Other";

/** Whether `value` is exactly one of `CATEGORIES`. */
export function isCategory(value: unknown): value is Category {
  return (CATEGORIES as readonly unknown[]).includes(value);
}

/**
 * The category an expense is shown under: the one stored with it or, for an
 * expense saved before categories existed, "Other".
 */
export function expenseCategory(expense: Expense): Category {
  return expense.category ?? DEFAULT_CATEGORY;
}
