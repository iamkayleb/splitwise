import type { Group } from "./groups";

/**
 * Total spent across a group's expenses, in minor units.
 *
 * Uses integer addition over `amountMinor` so totals never accumulate
 * floating-point rounding drift.
 */
export function groupTotalMinor(group: Group): number {
  let total = 0;
  for (const expense of group.expenses) {
    total += expense.amountMinor;
  }
  return total;
}

/** `"1 expense"`, `"3 expenses"`. */
export function expenseCount(n: number): string {
  return n === 1 ? "1 expense" : `${n} expenses`;
}
