import { computeBalances } from "./balances";
import { sortExpenses } from "./expenses";
import type { Expense, Group } from "./groups";
import { expenseShares } from "./split";

export type PersonSpending = { personId: string; paidMinor: number; shareMinor: number };

/**
 * How much each person paid for the group's expenses and how much of those
 * expenses was theirs, in minor units. `paidMinor - shareMinor` is exactly the
 * person's balance from `computeBalances`: this is the same sum, kept as its
 * two halves so a person can see why they are owed or owe.
 *
 * Shares come from `expenseShares`, so an expense with exact parts counts each
 * person's entered part and an equal split counts the same leftover minor
 * units `computeBalances` does. An expense split between nobody is skipped, as
 * `computeBalances` skips it.
 *
 * There is an entry for every person in the group, in the group's order,
 * including people in no expense (0 and 0). An id an expense names that is not
 * in the group still gets an entry, after the group's people, so the paid and
 * share totals each still equal the total spent.
 */
export function spendingByPerson(group: Group): PersonSpending[] {
  const spending = new Map<string, PersonSpending>(
    group.people.map((person) => [person.id, { personId: person.id, paidMinor: 0, shareMinor: 0 }]),
  );
  const entry = (id: string): PersonSpending => {
    let found = spending.get(id);
    if (!found) {
      found = { personId: id, paidMinor: 0, shareMinor: 0 };
      spending.set(id, found);
    }
    return found;
  };

  for (const expense of group.expenses) {
    if (expense.splitBetween.length === 0) continue;
    entry(expense.paidBy).paidMinor += expense.amountMinor;
    for (const [id, share] of expenseShares(expense)) {
      entry(id).shareMinor += share;
    }
  }

  return Array.from(spending.values());
}

export type PersonSummary = {
  paidMinor: number;
  shareMinor: number;
  sentMinor: number;
  receivedMinor: number;
  balanceMinor: number;
};

/**
 * One person's part in the group, in minor units: what they paid for
 * expenses, their share of them, what they paid back to others in recorded
 * payments (`sentMinor`) and what others paid back to them (`receivedMinor`).
 *
 * `balanceMinor` is the person's balance from `computeBalances`, and always
 * equals `paidMinor - shareMinor + sentMinor - receivedMinor`: paying someone
 * back moves a person towards being owed, as being paid back moves them
 * towards owing.
 *
 * `null` when no one in the group has that id, including a person who was
 * removed, so a stale link shows "not found" rather than a page of zeroes.
 */
export function personSummary(group: Group, personId: string): PersonSummary | null {
  if (!group.people.some((person) => person.id === personId)) return null;

  const spending = spendingByPerson(group).find((entry) => entry.personId === personId);
  let sentMinor = 0;
  let receivedMinor = 0;
  for (const settlement of group.settlements ?? []) {
    if (settlement.from === personId) sentMinor += settlement.amountMinor;
    if (settlement.to === personId) receivedMinor += settlement.amountMinor;
  }

  return {
    paidMinor: spending?.paidMinor ?? 0,
    shareMinor: spending?.shareMinor ?? 0,
    sentMinor,
    receivedMinor,
    balanceMinor: computeBalances(group).get(personId) ?? 0,
  };
}

export type PersonExpense = { expense: Expense; paidMinor: number; shareMinor: number };

/**
 * The expenses a person was part of, as the expense list orders them (most
 * recent first), each with what that person paid towards it and their share
 * of it in minor units. Part of means they paid for it or it was split
 * between them and others, so a payer outside the split is listed with a
 * share of 0.
 *
 * An expense split between nobody is left out, as `spendingByPerson` and
 * `computeBalances` leave it out, so the shares listed add up to the
 * person's `shareMinor` and what they paid adds up to their `paidMinor`.
 */
export function personExpenses(group: Group, personId: string): PersonExpense[] {
  const listed: PersonExpense[] = [];
  for (const expense of sortExpenses(group.expenses)) {
    if (expense.splitBetween.length === 0) continue;
    const paid = expense.paidBy === personId;
    if (!paid && !expense.splitBetween.includes(personId)) continue;
    listed.push({
      expense,
      paidMinor: paid ? expense.amountMinor : 0,
      shareMinor: expenseShares(expense).get(personId) ?? 0,
    });
  }
  return listed;
}
