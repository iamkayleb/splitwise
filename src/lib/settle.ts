export type Payment = {
  from: string;
  to: string;
  amountMinor: number;
};

type BalanceEntry = {
  id: string;
  balance: number;
  orderIndex: number;
};

type SideEntry = {
  id: string;
  amount: number;
  orderIndex: number;
};

/** Exact bitmask DP stays instant for small groups; larger ones fall back to greedy. */
const MAX_DP_PEOPLE = 16;

function collectEntries(
  balances: Map<string, number>,
  order: string[],
): { entries: BalanceEntry[]; orderIndexById: Map<string, number> } {
  const orderedIds: string[] = [];
  const seen = new Set<string>();

  for (const id of order) {
    if (!seen.has(id)) {
      seen.add(id);
      orderedIds.push(id);
    }
  }
  for (const id of balances.keys()) {
    if (!seen.has(id)) {
      seen.add(id);
      orderedIds.push(id);
    }
  }

  const orderIndexById = new Map<string, number>();
  const entries: BalanceEntry[] = [];
  let sum = 0;

  for (const id of orderedIds) {
    const index = orderIndexById.size;
    orderIndexById.set(id, index);

    const balance = balances.get(id) ?? 0;
    if (!Number.isSafeInteger(balance)) {
      throw new RangeError(
        `settleUp expects integer minor-unit balances, got ${balance} for ${id}`,
      );
    }
    if (balance === 0) continue;
    sum += balance;
    entries.push({ id, balance, orderIndex: index });
  }

  if (sum !== 0) {
    throw new RangeError(`settleUp expects balances to sum to 0, got ${sum}`);
  }

  return { entries, orderIndexById };
}

function compareSideEntries(a: SideEntry, b: SideEntry): number {
  if (b.amount !== a.amount) return b.amount - a.amount;
  return a.orderIndex - b.orderIndex;
}

function settleSubsetGreedily(entries: BalanceEntry[], payments: Payment[]): void {
  const debtors: SideEntry[] = [];
  const creditors: SideEntry[] = [];

  for (const entry of entries) {
    if (entry.balance < 0) {
      debtors.push({ id: entry.id, amount: -entry.balance, orderIndex: entry.orderIndex });
    } else if (entry.balance > 0) {
      creditors.push({ id: entry.id, amount: entry.balance, orderIndex: entry.orderIndex });
    }
  }

  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort(compareSideEntries);
    creditors.sort(compareSideEntries);

    const debtor = debtors[0]!;
    const creditor = creditors[0]!;
    const transfer = Math.min(debtor.amount, creditor.amount);

    payments.push({ from: debtor.id, to: creditor.id, amountMinor: transfer });

    debtor.amount -= transfer;
    creditor.amount -= transfer;
    if (debtor.amount === 0) debtors.shift();
    if (creditor.amount === 0) creditors.shift();
  }
}

/**
 * Computes a settle-up plan with the minimum number of payments that brings
 * every balance to zero.
 *
 * Minimizing payment count is equivalent to partitioning the non-zero balances
 * into the maximum number of disjoint zero-sum subsets, then settling each
 * irreducible subset with `size - 1` payments.
 */
export function settleUp(balances: Map<string, number>, order: string[]): Payment[] {
  const { entries, orderIndexById } = collectEntries(balances, order);
  if (entries.length === 0) return [];

  const payments: Payment[] = [];

  // Match exact opposite pairs first; pairing (x, -x) always preserves optimality
  // and shrinks the remaining subset DP.
  const sorted = [...entries].sort((a, b) => {
    const absDiff = Math.abs(b.balance) - Math.abs(a.balance);
    return absDiff !== 0 ? absDiff : a.orderIndex - b.orderIndex;
  });
  const used = new Array<boolean>(sorted.length).fill(false);

  for (let i = 0; i < sorted.length; i++) {
    if (used[i]) continue;
    const first = sorted[i]!;
    for (let j = i + 1; j < sorted.length; j++) {
      if (used[j]) continue;
      const second = sorted[j]!;
      if (first.balance + second.balance === 0) {
        used[i] = true;
        used[j] = true;
        const [from, to] = first.balance < 0 ? [first.id, second.id] : [second.id, first.id];
        payments.push({ from, to, amountMinor: Math.abs(first.balance) });
        break;
      }
    }
  }

  const remaining = sorted
    .filter((_, index) => !used[index])
    .sort((a, b) => a.orderIndex - b.orderIndex);

  if (remaining.length > MAX_DP_PEOPLE) {
    settleSubsetGreedily(remaining, payments);
  } else if (remaining.length > 0) {
    const m = remaining.length;
    const size = 1 << m;
    const subsetSum = new Float64Array(size);

    for (let mask = 1; mask < size; mask++) {
      const lsb = mask & -mask;
      const bitIndex = Math.clz32(lsb) ^ 31;
      subsetSum[mask] = subsetSum[mask ^ lsb]! + remaining[bitIndex]!.balance;
    }

    const dp = new Int32Array(size);
    const choice = new Int32Array(size);

    for (let mask = 1; mask < size; mask++) {
      if (subsetSum[mask] !== 0) continue;
      const lsb = mask & -mask;
      const rest = mask ^ lsb;
      let bestCount = 1;
      let bestSub = mask;

      for (let subRest = rest; subRest > 0; subRest = (subRest - 1) & rest) {
        const sub = subRest | lsb;
        if (subsetSum[sub] === 0) {
          const candidate = 1 + dp[mask ^ sub]!;
          if (candidate > bestCount) {
            bestCount = candidate;
            bestSub = sub;
          }
        }
      }

      dp[mask] = bestCount;
      choice[mask] = bestSub;
    }

    let mask = size - 1;
    while (mask !== 0) {
      const sub = choice[mask]!;
      const subset: BalanceEntry[] = [];
      for (let i = 0; i < m; i++) {
        if ((sub & (1 << i)) !== 0) subset.push(remaining[i]!);
      }
      settleSubsetGreedily(subset, payments);
      mask ^= sub;
    }
  }

  payments.sort((a, b) => {
    if (b.amountMinor !== a.amountMinor) return b.amountMinor - a.amountMinor;
    const fromDiff = (orderIndexById.get(a.from) ?? 0) - (orderIndexById.get(b.from) ?? 0);
    if (fromDiff !== 0) return fromDiff;
    return (orderIndexById.get(a.to) ?? 0) - (orderIndexById.get(b.to) ?? 0);
  });

  return payments;
}

/**
 * The payments in a settle-up plan that involve one person, as payer or
 * payee, in the plan's order. Empty when the person has nothing to settle.
 */
export function paymentsFor(payments: Payment[], personId: string): Payment[] {
  return payments.filter((payment) => payment.from === personId || payment.to === personId);
}
