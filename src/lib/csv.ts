import { expenseCategory } from "./categories";
import { expenseDate, sortExpenses } from "./expenses";
import type { Group } from "./groups";
import { formatMoneyInput } from "./money";

/** The columns of the file, in order. */
export const CSV_HEADER = [
  "Date",
  "Description",
  "Category",
  "Paid by",
  "Amount",
  "Currency",
  "Split between",
  "Note",
] as const;

/**
 * One field as CSV writes it: as it is, or, when it holds a comma, a double
 * quote or a line break, wrapped in double quotes with each quote doubled.
 */
function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * A group's expenses as a CSV file that any spreadsheet app opens:
 *
 * ```
 * Date,Description,Category,Paid by,Amount,Currency,Split between,Note
 * 2026-12-20,Dinner,Other,Ada,9000.00,NGN,Ada; Bayo; Chi,
 * ```
 *
 * The header comes first, then one row per expense in the order the group page
 * lists them, newest first. Amounts are plain decimals in major units, so a
 * spreadsheet can add them up; people are written by name, not id, and the
 * people an expense is split between are joined by "; ". Recorded payments are
 * not included. Lines end in `\r\n`, with no trailing line break.
 */
export function expensesCsv(group: Group): string {
  const names = new Map(group.people.map((person) => [person.id, person.name]));
  const rows = sortExpenses(group.expenses).map((expense) => [
    expenseDate(expense),
    expense.description,
    expenseCategory(expense),
    names.get(expense.paidBy) ?? "Someone",
    formatMoneyInput(expense.amountMinor),
    group.currency,
    expense.splitBetween
      .map((id) => names.get(id))
      .filter((name): name is string => name !== undefined)
      .join("; "),
    expense.note ?? "",
  ]);
  return [[...CSV_HEADER], ...rows].map((row) => row.map(csvField).join(",")).join("\r\n");
}

/**
 * The name the file is saved under: `"Lagos trip!"` → `"lagos-trip-expenses.csv"`.
 * Anything but letters and digits becomes a single `-`, with none left at
 * either end; a name with no letters or digits gives `"expenses.csv"`.
 */
export function csvFileName(group: Group): string {
  const slug = group.name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return slug ? `${slug}-expenses.csv` : "expenses.csv";
}
