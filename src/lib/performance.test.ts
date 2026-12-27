import { describe, expect, it } from "vitest";

import { computeBalances } from "./balances";
import { largeGroup } from "./fixtures/largeGroup";
import { settleUp } from "./settle";
import { groupSummary } from "./summary";

/** How many times the calculations run; the limit applies to the average. */
const RUNS = 5;

/** The most one run of balances, settle-up plan and summary may take on average. */
const LIMIT_MS = 50;

describe("performance with the largest group", () => {
  it("[AC-1] computes balances, the settle-up plan and the summary for 12 people and 200 expenses in under 50 ms on average", () => {
    const group = largeGroup();
    const order = group.people.map((person) => person.id);

    let totalMs = 0;
    let balances = new Map<string, number>();
    for (let run = 0; run < RUNS; run += 1) {
      const start = performance.now();
      balances = computeBalances(group);
      settleUp(balances, order);
      groupSummary(group);
      totalMs += performance.now() - start;
    }

    expect(totalMs / RUNS).toBeLessThan(LIMIT_MS);

    let sum = 0;
    for (const balance of balances.values()) sum += balance;
    expect(sum).toBe(0);
  });

  it("settles every balance in the largest group to zero", () => {
    const group = largeGroup();
    const balances = computeBalances(group);
    const payments = settleUp(
      balances,
      group.people.map((person) => person.id),
    );

    const after = new Map(balances);
    for (const payment of payments) {
      after.set(payment.from, (after.get(payment.from) ?? 0) + payment.amountMinor);
      after.set(payment.to, (after.get(payment.to) ?? 0) - payment.amountMinor);
    }
    expect([...after.values()].every((balance) => balance === 0)).toBe(true);
    expect(payments.length).toBeLessThan(group.people.length);
  });
});
