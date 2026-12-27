import { expenseDate } from "./expenses";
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

export type MonthSpending = { month: string; totalMinor: number; count: number };

/**
 * What the group spent in each calendar month, newest month first: `month` is
 * `YYYY-MM`, `totalMinor` the sum of that month's expenses in minor units and
 * `count` how many there were.
 *
 * An expense belongs to the month of the day it was spent (`expenseDate`), so
 * one entered on 2 December for 30 November counts in November. Only months
 * with an expense are listed. Payments between people are not spending and
 * are ignored.
 */
export function spendingByMonth(group: Group): MonthSpending[] {
  const months = new Map<string, MonthSpending>();
  for (const expense of group.expenses) {
    const month = expenseDate(expense).slice(0, 7);
    const entry = months.get(month);
    if (entry) {
      entry.totalMinor += expense.amountMinor;
      entry.count += 1;
    } else {
      months.set(month, { month, totalMinor: expense.amountMinor, count: 1 });
    }
  }
  // `YYYY-MM` compares as text in date order.
  return Array.from(months.values()).sort((a, b) =>
    a.month < b.month ? 1 : a.month > b.month ? -1 : 0,
  );
}
