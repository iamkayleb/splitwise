import { computeBalances } from "./balances";
import type { Group } from "./groups";
import { formatMoney } from "./money";
import { settleUp } from "./settle";

/**
 * A short plain-text summary of a group, ready to paste into a chat app:
 *
 * ```
 * Lagos trip (NGN)
 * Total spent: ₦9,000.00
 *
 * To settle up:
 * - Bayo pays Ada ₦3,000.00
 * - Chi pays Ada ₦3,000.00
 * ```
 *
 * The payments come from `computeBalances` and `settleUp`, in the group's
 * people order, exactly as the group page shows them; this adds no maths of its
 * own. When nobody owes anything, the list is replaced by
 * "Everyone is settled up." Lines end in `\n`, with no trailing newline.
 */
export function groupSummary(group: Group): string {
  const names = new Map(group.people.map((person) => [person.id, person.name]));
  const total = group.expenses.reduce((sum, expense) => sum + expense.amountMinor, 0);
  const payments = settleUp(
    computeBalances(group),
    group.people.map((person) => person.id),
  );

  const lines = [
    `${group.name} (${group.currency})`,
    `Total spent: ${formatMoney(total, group.currency)}`,
    "",
  ];

  if (payments.length === 0) {
    lines.push("Everyone is settled up.");
  } else {
    lines.push("To settle up:");
    for (const payment of payments) {
      const from = names.get(payment.from) ?? "Someone";
      const to = names.get(payment.to) ?? "Someone";
      lines.push(`- ${from} pays ${to} ${formatMoney(payment.amountMinor, group.currency)}`);
    }
  }

  return lines.join("\n");
}
