import type { Expense } from "./groups";

/**
 * Splits an integer minor-unit amount equally across `personIds`.
 *
 * Leftover minor units (remainder after integer division) are given one at a
 * time from the start of `personIds`, so the shares always sum exactly to
 * `amountMinor` with no cent created or lost.
 */
export function splitEqually(amountMinor: number, personIds: string[]): Map<string, number> {
  if (personIds.length === 0) {
    throw new Error("splitEqually requires at least one person");
  }
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) {
    throw new RangeError(`splitEqually expects a non-negative integer amount, got ${amountMinor}`);
  }
  if (new Set(personIds).size !== personIds.length) {
    throw new Error("splitEqually requires distinct person ids");
  }

  const count = personIds.length;
  const base = Math.floor(amountMinor / count);
  const remainder = amountMinor % count;
  const shares = new Map<string, number>();

  for (const [index, id] of personIds.entries()) {
    shares.set(id, base + (index < remainder ? 1 : 0));
  }

  return shares;
}

/**
 * Splits an integer minor-unit amount in proportion to whole-number `weights`
 * (shares, or percentages in hundredths), given as `[personId, weight]` pairs.
 *
 * Each person first gets the whole minor units of their exact proportion. The
 * minor units left over go one at a time to the largest fractional remainders,
 * ties going to whoever comes first in `weights`, so the parts always sum
 * exactly to `amountMinor` and a weight of zero always gets zero.
 */
export function splitByWeights(
  amountMinor: number,
  weights: [string, number][],
): Map<string, number> {
  if (weights.length === 0) {
    throw new Error("splitByWeights requires at least one person");
  }
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) {
    throw new RangeError(
      `splitByWeights expects a non-negative integer amount, got ${amountMinor}`,
    );
  }
  if (new Set(weights.map(([id]) => id)).size !== weights.length) {
    throw new Error("splitByWeights requires distinct person ids");
  }
  for (const [id, weight] of weights) {
    if (!Number.isSafeInteger(weight) || weight < 0) {
      throw new RangeError(
        `splitByWeights expects a non-negative whole weight for ${id}, got ${weight}`,
      );
    }
  }

  // BigInt keeps amount × weight exact however large the amount is.
  const total = weights.reduce((sum, [, weight]) => sum + BigInt(weight), 0n);
  if (total === 0n) {
    throw new RangeError("splitByWeights requires the weights to add up to more than zero");
  }

  const amount = BigInt(amountMinor);
  const parts = weights.map(([id, weight], index) => {
    const scaled = amount * BigInt(weight);
    return { id, index, part: Number(scaled / total), remainder: scaled % total };
  });

  let leftover = amountMinor - parts.reduce((sum, { part }) => sum + part, 0);
  const byRemainder = [...parts].sort((a, b) =>
    a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
  );
  for (const entry of byRemainder) {
    if (leftover === 0) break;
    entry.part += 1;
    leftover -= 1;
  }

  return new Map(parts.map(({ id, part }) => [id, part]));
}

/**
 * What each person an expense was for owes towards it, in minor units: the
 * stored `shares` when the parts were entered exactly or by weight, otherwise an equal split
 * from `splitEqually`. Either way the shares add up to `amountMinor`.
 */
export function expenseShares(expense: Expense): Map<string, number> {
  if (expense.shares) return new Map(Object.entries(expense.shares));
  return splitEqually(expense.amountMinor, expense.splitBetween);
}
