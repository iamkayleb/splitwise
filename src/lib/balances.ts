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
 * A recorded payment (`group.settlements`) adds its amount to the person who
 * paid and takes it from the person paid, so Bayo handing Ada what he owed
 * brings both of them closer to 0. It too adds as much as it takes away. A
 * group saved before payments could be recorded has none.
 *
 * The map has an entry for every person in the group, in the group's order,
 * including people in no expense (balance 0). An id an expense or payment
 * names that is not in the group still gets an entry, after the group's people,
 * so the total stays 0 rather than quietly losing money.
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

  for (const settlement of group.settlements ?? []) {
    add(settlement.from, settlement.amountMinor);
    add(settlement.to, -settlement.amountMinor);
  }

  return balances;
}

/**
 * Whether the group is done: it has at least one expense and every balance
 * from `computeBalances` is 0, so the settle-up plan has nothing left in it.
 *
 * A group with no expenses is not settled but simply empty, so the home screen
 * does not call a group nobody has used yet "Settled".
 */
export function isSettled(group: Group): boolean {
  if (group.expenses.length === 0) return false;
  for (const balance of computeBalances(group).values()) {
    if (balance !== 0) return false;
  }
  return true;
}
