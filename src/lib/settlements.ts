import { computeBalances } from "./balances";
import { calendarDate } from "./dates";
import type { Group, Settlement } from "./groups";
import { amountProblem, parseMoney } from "./money";
import { settleUp } from "./settle";

/** What is recorded: who paid whom, and how much in minor units. */
export type SettlementDraft = { from: string; to: string; amountMinor: number };

/** A payment as typed into the record-payment form: the amount is still text. */
export type TypedSettlementDraft = { from: string; to: string; amount: string };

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
 * `recordSettlement` for a payment whose amount a person typed. A wrong amount
 * is refused with `amountProblem`'s message, the same one the expense form
 * shows, so the two forms never describe the same mistake two ways.
 */
export function recordTypedSettlement(
  group: Group,
  draft: TypedSettlementDraft,
  newId: () => string,
  now: Date,
): RecordSettlementResult {
  const { from, to, amount } = draft;
  // Two of the same person is the first thing to fix, whatever the amount says.
  const problem = from === to ? null : amountProblem(amount);
  if (problem) return { ok: false, error: problem };
  return recordSettlement(group, { from, to, amountMinor: parseMoney(amount) ?? 0 }, newId, now);
}

/**
 * Returns a copy of `group` with every payment of its settle-up plan recorded,
 * so every balance from `computeBalances` is 0 afterwards.
 *
 * The plan is the one the group page shows: `settleUp` over the balances, in
 * the group's people order. The payments are recorded last, in the plan's
 * order, each with its own id from `newId` and dated the day `now` falls on
 * where the person is, as `recordSettlement` dates one.
 *
 * A group with nothing to settle is returned unchanged (the same object), so
 * pressing the button twice, or in a tab that is behind, records nothing.
 */
export function recordAllSettlements(group: Group, newId: () => string, now: Date): Group {
  const plan = settleUp(
    computeBalances(group),
    group.people.map((person) => person.id),
  );
  if (plan.length === 0) return group;

  const date = calendarDate(now);
  const createdAt = now.toISOString();
  return {
    ...group,
    settlements: [
      ...(group.settlements ?? []),
      ...plan.map(({ from, to, amountMinor }) => ({
        id: newId(),
        from,
        to,
        amountMinor,
        date,
        createdAt,
      })),
    ],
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
