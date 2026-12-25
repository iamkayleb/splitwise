import type { Group } from "./groups";
import { expenseShares } from "./split";

/**
 * Each person's balance in the group, in minor units: positive when the group
 * owes them money, negative when they owe the group.
 *
 * For every expense the payer is credited the whole amount and everyone it was
 * for is debited their share from `expenseShares`: the exact part entered for
 * them, or an equal split in which leftover minor units fall on the people
 * listed first in `splitBetween` (the group's order, as `createExpense` stores
 * it). Every expense adds as much as it takes away, so the balances always sum
 * to exactly 0.
 *
 * The map has an entry for every person in the group, in the group's order,
 * including people in no expense (balance 0). An id an expense names that is
 * not in the group still gets an entry, after the group's people, so the total
 * stays 0 rather than quietly losing money.
 */
export function computeBalances(group: Group): Map<string, number> {
  const balances = new Map<string, number>(group.people.map((person) => [person.id, 0]));
  const add = (id: string, minor: number) => balances.set(id, (balances.get(id) ?? 0) + minor);

  for (const expense of group.expenses) {
    if (expense.splitBetween.length === 0) continue;
    add(expense.paidBy, expense.amountMinor);
    for (const [id, share] of expenseShares(expense)) {
      add(id, -share);
    }
  }

  return balances;
}
