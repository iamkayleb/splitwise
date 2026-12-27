import { CATEGORIES } from "../categories";
import type { Expense, Group, Person } from "../groups";

/**
 * The largest group Fairshare is built for: twelve people on a long trip with
 * two hundred expenses between them. Performance tests run the calculations and
 * screens against it.
 *
 * Everything is derived from the expense's position, never from the clock or a
 * random number, so the group is identical on every run and a timing that
 * changes means the code changed, not the data.
 *
 * The expenses mix what real ones look like: equal splits between everyone and
 * between some, exact splits, categories, notes, and twenty days of dates.
 * Each description ends in a three-digit number (`#001` to `#200`), so typing
 * one description finds that expense and no other.
 */

const NAMES = [
  "Ada",
  "Bayo",
  "Chi",
  "Dayo",
  "Emeka",
  "Funmi",
  "Gbenga",
  "Halima",
  "Ife",
  "Jide",
  "Kemi",
  "Lola",
];

const ITEMS = [
  "Dinner at the beach bar",
  "Taxi to the market",
  "Guesthouse night",
  "Groceries for breakfast",
  "Boat tour tickets",
  "Fuel for the van",
  "Museum entry",
  "Lunch by the lagoon",
];

export const LARGE_GROUP_EXPENSE_COUNT = 200;

function pad(value: number, length: number): string {
  return String(value).padStart(length, "0");
}

export function largeGroup(): Group {
  const people: Person[] = NAMES.map((name, index) => ({
    id: `p${pad(index + 1, 2)}`,
    name,
  }));
  const ids = people.map((person) => person.id);

  const expenses: Expense[] = [];
  for (let index = 0; index < LARGE_GROUP_EXPENSE_COUNT; index += 1) {
    const number = index + 1;
    // Between 1,000.00 and about 60,000.00, varying from one expense to the next.
    const amountMinor = 100_000 + ((index * 791_937) % 5_900_000) + (index % 13);
    const paidBy = ids[(index * 5) % ids.length]!;

    // Every third expense is for a run of five people starting at the payer's
    // neighbour; the rest are for everyone.
    const splitBetween =
      index % 3 === 0
        ? ids.filter((_, i) => (i - ((index * 5 + 1) % ids.length) + ids.length) % ids.length < 5)
        : [...ids];

    const expense: Expense = {
      id: `e${pad(number, 3)}`,
      description: `${ITEMS[index % ITEMS.length]} #${pad(number, 3)}`,
      amountMinor,
      paidBy,
      splitBetween,
      date: `2026-07-${pad(1 + Math.floor(index / 10), 2)}`,
      category: CATEGORIES[index % CATEGORIES.length],
      createdAt: `2026-07-${pad(1 + Math.floor(index / 10), 2)}T${pad(8 + (index % 10), 2)}:00:00.000Z`,
    };

    // Every fifth expense is an exact split: everyone but the last person in
    // the split pays a fixed part, and the last pays whatever is left.
    if (index % 5 === 0) {
      const part = Math.floor(amountMinor / (splitBetween.length + 1));
      const shares: Record<string, number> = {};
      splitBetween.forEach((id, i) => {
        shares[id] = i < splitBetween.length - 1 ? part : amountMinor - part * i;
      });
      expense.shares = shares;
    }

    if (index % 7 === 0) {
      expense.note = `Receipt kept by ${NAMES[index % NAMES.length]}`;
    }

    expenses.push(expense);
  }

  return {
    id: "large-group",
    name: "Coast trip",
    currency: "NGN",
    people,
    expenses,
  };
}
