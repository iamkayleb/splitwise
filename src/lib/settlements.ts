import { calendarDate } from "./dates";
import type { Group, Settlement } from "./groups";

/** What is recorded: who paid whom, and how much in minor units. */
export type SettlementDraft = { from: string; to: string; amountMinor: number };

export type RecordSettlementResult = { ok: true; group: Group } | { ok: false; error: string };

/**
 * Returns a copy of `group` with a payment from `from` to `to` recorded last,
 * or the message saying what to fix.
 *
 * The two people must be different people in the group, and the amount a
 * positive whole number of minor units: anything else would make the balances
 * stop summing to zero, or record a payment nobody could have made.
 *
 * The payment is dated the day `now` falls on where the person is. `newId` and
 * `now` are passed in so this stays a pure function and tests can predict them.
 */
export function recordSettlement(
  group: Group,
  draft: SettlementDraft,
  newId: () => string,
  now: Date,
): RecordSettlementResult {
  const { from, to, amountMinor } = draft;

  if (from === to) return { ok: false, error: "Choose two different people." };

  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    return { ok: false, error: "Enter an amount greater than zero." };
  }

  const ids = new Set(group.people.map((person) => person.id));
  if (!ids.has(from) || !ids.has(to)) {
    return { ok: false, error: "Choose people in this group." };
  }

  return {
    ok: true,
    group: {
      ...group,
      settlements: [
        ...(group.settlements ?? []),
        {
          id: newId(),
          from,
          to,
          amountMinor,
          date: calendarDate(now),
          createdAt: now.toISOString(),
        },
      ],
    },
  };
}

/**
 * Returns a new group without the payment with this id, leaving the input, its
 * other payments and its expenses as they were.
 *
 * An unknown id returns the group unchanged (the same object), so deleting a
 * payment another tab already removed is harmless rather than an error.
 */
export function removeSettlement(group: Group, settlementId: string): Group {
  const settlements = group.settlements ?? [];
  if (!settlements.some((settlement) => settlement.id === settlementId)) return group;
  return {
    ...group,
    settlements: settlements.filter((settlement) => settlement.id !== settlementId),
  };
}

/**
 * The payments as the list shows them: the most recent day first and, within a
 * day, the one recorded last first. A new array; the one passed in is not changed.
 */
export function sortSettlements(settlements: Settlement[]): Settlement[] {
  // Both are ISO 8601, so comparing the text compares the dates.
  const newestFirst = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0);
  return [...settlements].sort(
    (a, b) => newestFirst(a.date, b.date) || newestFirst(a.createdAt, b.createdAt),
  );
}
