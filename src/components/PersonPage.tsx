import { useEffect, useRef, useState } from "react";

import { computeBalances } from "../lib/balances";
import { formatCalendarDate } from "../lib/dates";
import { expenseDate } from "../lib/expenses";
import type { Group, Settlement } from "../lib/groups";
import { newId } from "../lib/id";
import { formatMoney } from "../lib/money";
import { paymentsFor, settleUp, type Payment } from "../lib/settle";
import { recordSettlement } from "../lib/settlements";
import { personExpenses, personSummary } from "../lib/spending";
import { GroupNotFound } from "./GroupNotFound";

const primaryLinkClass =
  "inline-flex min-h-11 items-center justify-center rounded-btn bg-accent px-5 " +
  "text-ds-base font-semibold text-accent-contrast focus-visible:outline " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const secondaryLinkClass =
  "inline-flex min-h-11 items-center justify-center rounded-btn border border-default " +
  "px-4 text-ds-sm font-semibold text-ink focus-visible:outline focus-visible:outline-2 " +
  "focus-visible:outline-accent";

type Props = {
  group: Group | undefined;
  personId: string;
  /** Stores a payment; throws when the browser refuses to store it. */
  onRecordPayment: (groupId: string, settlement: Settlement) => void;
};

/**
 * The `#/groups/<id>/people/<personId>` screen: one person's balance, the
 * payments in the group's settle-up plan that involve them, and how the
 * balance came about, from what they paid, their share, the payments they sent
 * or received, and the expenses they were part of.
 */
export function PersonPage({ group, personId, onRecordPayment }: Props) {
  // What the last "Record payment" did, read out because the line it was on goes away.
  const [settleStatus, setSettleStatus] = useState("");
  const [settleError, setSettleError] = useState<string | null>(null);
  // Where focus goes once the next render has put that element on the page,
  // because the button that had it is gone.
  const focusAfterRender = useRef<string | null>(null);

  useEffect(() => {
    if (focusAfterRender.current === null) return;
    document.getElementById(focusAfterRender.current)?.focus();
    focusAfterRender.current = null;
  });

  if (!group) return <GroupNotFound />;

  const groupHref = `#/groups/${encodeURIComponent(group.id)}`;
  const person = group.people.find((p) => p.id === personId);
  const summary = personSummary(group, personId);
  if (!person || !summary) return <PersonNotFound groupHref={groupHref} groupName={group.name} />;

  const peopleById = new Map(group.people.map((p) => [p.id, p.name]));
  const expenses = personExpenses(group, personId);
  // Newest first, as the expense list orders expenses.
  const payments = (group.settlements ?? [])
    .filter((settlement) => settlement.from === personId || settlement.to === personId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  const money = (amountMinor: number) => formatMoney(amountMinor, group.currency);
  const balance = summary.balanceMinor;
  // The group page's plan, narrowed to this person, so the two never disagree.
  const plan = paymentsFor(
    settleUp(
      computeBalances(group),
      group.people.map((p) => p.id),
    ),
    personId,
  );

  function recordPayment(payment: Payment) {
    if (!group) return;
    const result = recordSettlement(group, payment, newId, new Date());
    const settlement = result.ok ? result.group.settlements?.at(-1) : undefined;
    if (!settlement) {
      setSettleStatus("");
      setSettleError(result.ok ? null : result.error);
      return;
    }
    const fromName = peopleById.get(payment.from) ?? "Someone";
    const toName = peopleById.get(payment.to) ?? "Someone";
    try {
      onRecordPayment(group.id, settlement);
      setSettleError(null);
      setSettleStatus(`Recorded: ${fromName} paid ${toName} ${money(payment.amountMinor)}.`);
      // The line, and the button that had focus, are gone after the next render.
      focusAfterRender.current = "person-settle-heading";
    } catch {
      setSettleStatus("");
      setSettleError(
        "The payment was not recorded: this browser refused to store it. Allow this site to " +
          "store data (it is turned off in some private windows), then record it again.",
      );
    }
  }

  const totals: { label: string; amountMinor: number }[] = [
    { label: "Paid", amountMinor: summary.paidMinor },
    { label: "Share", amountMinor: summary.shareMinor },
  ];
  if (summary.sentMinor > 0)
    totals.push({ label: "Payments sent", amountMinor: summary.sentMinor });
  if (summary.receivedMinor > 0) {
    totals.push({ label: "Payments received", amountMinor: summary.receivedMinor });
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col gap-6 px-6 py-12">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <p className="text-ds-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Fairshare
          </p>
          <a href={groupHref} className={secondaryLinkClass}>
            Back to {group.name}
          </a>
        </div>
        <div>
          <h1 className="break-words font-heading text-3xl text-ink">{person.name}</h1>
          {balance > 0 ? (
            <p data-testid="person-balance" className="mt-1 text-ds-base text-pos">
              {person.name} is owed {money(balance)}
            </p>
          ) : balance < 0 ? (
            <p data-testid="person-balance" className="mt-1 text-ds-base text-neg">
              {person.name} owes {money(-balance)}
            </p>
          ) : (
            <p data-testid="person-balance" className="mt-1 text-ds-base text-muted">
              {person.name} is settled up
            </p>
          )}
        </div>
      </header>

      <section aria-labelledby="person-settle-heading" className="flex flex-col gap-3">
        <h2
          id="person-settle-heading"
          tabIndex={-1}
          className="font-heading text-lg text-ink focus:outline-none"
        >
          Settle up
        </h2>
        {/* Kept on the page while empty, so screen readers announce it when it fills. */}
        <p aria-live="polite" className="text-ds-sm text-muted empty:sr-only">
          {settleStatus}
        </p>
        {settleError && (
          <p role="alert" className="rounded-card border border-neg bg-surface p-card text-neg">
            {settleError}
          </p>
        )}
        {plan.length === 0 ? (
          <div
            data-testid="person-settle-empty"
            className="rounded-card border border-default bg-surface p-card"
          >
            <p className="text-ds-base font-semibold text-ink">
              {person.name} has nothing to settle.
            </p>
          </div>
        ) : (
          <ul
            data-testid="person-settle-list"
            className="divide-y divide-row rounded-card border border-default bg-surface"
          >
            {plan.map((payment) => {
              const fromName = peopleById.get(payment.from) ?? "Someone";
              const toName = peopleById.get(payment.to) ?? "Someone";
              return (
                <li
                  key={`${payment.from}-${payment.to}`}
                  className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 px-card py-3"
                >
                  <span
                    data-testid="person-settle-payment"
                    className="flex min-w-0 flex-1 basis-full items-baseline justify-between gap-4"
                  >
                    <span className="min-w-0 break-words text-ds-base text-ink">
                      <span className="font-semibold">{fromName}</span>{" "}
                      <span className="text-muted">pays</span>{" "}
                      <span className="font-semibold">{toName}</span>
                    </span>{" "}
                    <span className="shrink-0 text-ds-base font-semibold text-accent">
                      {money(payment.amountMinor)}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Record payment: ${fromName} pays ${toName}`}
                    onClick={() => recordPayment(payment)}
                    className={secondaryLinkClass}
                  >
                    Record payment
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="totals-heading" className="flex flex-col gap-3">
        <h2 id="totals-heading" className="font-heading text-lg text-ink">
          How it adds up
        </h2>
        <dl
          data-testid="person-totals"
          className="divide-y divide-row rounded-card border border-default bg-surface"
        >
          {totals.map((total) => (
            <div
              key={total.label}
              data-testid="person-total"
              className="flex items-baseline justify-between gap-4 px-card py-3"
            >
              <dt className="text-ds-base text-muted">{total.label}</dt>{" "}
              <dd className="shrink-0 text-ds-base font-semibold text-ink">
                {money(total.amountMinor)}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {payments.length > 0 && (
        <section aria-labelledby="payments-heading" className="flex flex-col gap-3">
          <h2 id="payments-heading" className="font-heading text-lg text-ink">
            Payments
          </h2>
          <ul className="divide-y divide-row rounded-card border border-default bg-surface">
            {payments.map((settlement) => {
              const fromName = peopleById.get(settlement.from) ?? "Someone";
              const toName = peopleById.get(settlement.to) ?? "Someone";
              return (
                <li
                  key={settlement.id}
                  className="flex items-baseline justify-between gap-4 px-card py-3"
                >
                  <span className="min-w-0">
                    <span className="block break-words text-ds-base text-ink">
                      <span className="font-semibold">{fromName}</span>{" "}
                      <span className="text-muted">paid</span>{" "}
                      <span className="font-semibold">{toName}</span>
                    </span>{" "}
                    <time dateTime={settlement.date} className="block text-ds-sm text-muted">
                      {formatCalendarDate(settlement.date)}
                    </time>
                  </span>{" "}
                  <span className="shrink-0 text-ds-base font-semibold text-ink">
                    {money(settlement.amountMinor)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="person-expenses-heading" className="flex flex-col gap-3">
        <h2 id="person-expenses-heading" className="font-heading text-lg text-ink">
          Expenses
        </h2>
        {expenses.length === 0 ? (
          <div
            data-testid="person-expenses-empty"
            className="rounded-card border border-default bg-surface p-card"
          >
            <p className="text-ds-base font-semibold text-ink">No expenses yet</p>
            <p className="mt-1 text-ds-sm text-muted">
              {person.name} has not paid for or shared any expense in {group.name}.
            </p>
          </div>
        ) : (
          <ul
            data-testid="person-expenses-list"
            className="divide-y divide-row rounded-card border border-default bg-surface"
          >
            {expenses.map(({ expense, paidMinor, shareMinor }) => {
              const day = expenseDate(expense);
              const payerName = peopleById.get(expense.paidBy) ?? "Someone";
              return (
                <li
                  key={expense.id}
                  data-testid="person-expense"
                  className="flex items-start justify-between gap-4 px-card py-3"
                >
                  <div className="min-w-0">
                    <p className="break-words text-ds-base font-semibold text-ink">
                      {expense.description}
                    </p>{" "}
                    <p className="text-ds-sm text-muted">
                      <time dateTime={day} className="text-ink">
                        {formatCalendarDate(day)}
                      </time>
                      <span aria-hidden="true"> · </span>
                      {paidMinor > 0 ? (
                        <>
                          Paid <span className="text-ink">{money(paidMinor)}</span>
                        </>
                      ) : (
                        <>
                          Paid by <span className="text-ink">{payerName}</span>
                        </>
                      )}
                      <span aria-hidden="true"> · </span>
                      <span>{money(expense.amountMinor)} in total</span>
                    </p>
                  </div>{" "}
                  <p className="shrink-0 text-right">
                    <span className="block text-ds-base font-semibold text-ink">
                      {money(shareMinor)}
                    </span>{" "}
                    <span className="block text-ds-sm text-muted">share</span>
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}

/** Shown when the group exists but no one in it has the id in the address. */
function PersonNotFound({ groupHref, groupName }: { groupHref: string; groupName: string }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col gap-6 px-6 py-12">
      <header className="space-y-2">
        <p className="text-ds-xs font-semibold uppercase tracking-[0.2em] text-accent">Fairshare</p>
        <h1 className="font-heading text-3xl text-ink">Person not found</h1>
        <p className="text-ds-base text-muted">We couldn&apos;t find that person.</p>
      </header>
      <div className="flex flex-wrap gap-3">
        <a href="#/" className={primaryLinkClass}>
          All groups
        </a>
        <a href={groupHref} className={secondaryLinkClass}>
          Back to {groupName}
        </a>
      </div>
    </main>
  );
}
