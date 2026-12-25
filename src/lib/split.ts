import type { Expense } from "./groups";

/**
 * Splits an integer minor-unit amount equally across `personIds`.
 *
 * Leftover minor units (remainder after integer division) are given one at a
 * time from the start of `personIds`, so the shares always sum exactly to
 * `amountMinor` with no cent created or lost.
 */
export function splitEqually(amountMinor: number, personIds: string[]): Map<string, number> {
  if (personIds.length === 0) {
    throw new Error("splitEqually requires at least one person");
  }
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) {
    throw new RangeError(`splitEqually expects a non-negative integer amount, got ${amountMinor}`);
  }
  if (new Set(personIds).size !== personIds.length) {
    throw new Error("splitEqually requires distinct person ids");
  }

  const count = personIds.length;
  const base = Math.floor(amountMinor / count);
  const remainder = amountMinor % count;
  const shares = new Map<string, number>();

  for (const [index, id] of personIds.entries()) {
    shares.set(id, base + (index < remainder ? 1 : 0));
  }

  return shares;
}

/**
 * What each person an expense was for owes towards it, in minor units: the
 * stored `shares` when the parts were entered exactly, otherwise an equal split
 * from `splitEqually`. Either way the shares add up to `amountMinor`.
 */
export function expenseShares(expense: Expense): Map<string, number> {
  if (expense.shares) return new Map(Object.entries(expense.shares));
  return splitEqually(expense.amountMinor, expense.splitBetween);
}
