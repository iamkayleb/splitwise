import { useEffect, useRef, useState, type FormEvent } from "react";

import { computeBalances } from "../lib/balances";
import {
  CATEGORIES,
  DEFAULT_CATEGORY,
  expenseCategory,
  isCategory,
  type Category,
} from "../lib/categories";
import { calendarDate, formatCalendarDate, formatMonth } from "../lib/dates";
import {
  createExpense,
  draftFromExpense,
  expenseDate,
  filterExpenses,
  formatPercentage,
  parsePercentage,
  parseShares,
  sortExpenses,
  updateExpense,
  type ExpenseDraft,
  type ExpenseDraftErrors,
  type SplitMode,
} from "../lib/expenses";
import {
  NOTE_MAX_LENGTH,
  peopleCount,
  type Expense,
  type Group,
  type Settlement,
} from "../lib/groups";
import { newId } from "../lib/id";
import { currencySymbol, formatMoney, parseMoney } from "../lib/money";
import { settleUp, type Payment } from "../lib/settle";
import {
  recordAllSettlements,
  recordSettlement,
  recordTypedSettlement,
  sortSettlements,
} from "../lib/settlements";
import { spendingByPerson } from "../lib/spending";
import { clearDraft, loadDraft, saveDraft } from "../lib/storage";
import { groupSummary } from "../lib/summary";
import { expenseCount, spendingByMonth } from "../lib/totals";
import { GroupNotFound } from "./GroupNotFound";

const inputClass =
  "block min-h-11 w-full rounded-input border border-row bg-input px-control-x py-control-y " +
  "text-base text-ink focus:border-accent focus:outline-none aria-[invalid=true]:border-neg";

const primaryButtonClass =
  "inline-flex min-h-11 items-center justify-center rounded-btn bg-accent px-4 " +
  "text-ds-base font-semibold text-accent-contrast focus-visible:outline " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const secondaryLinkClass =
  "inline-flex min-h-11 items-center justify-center rounded-btn border border-default " +
  "px-4 text-ds-sm font-semibold text-ink focus-visible:outline focus-visible:outline-2 " +
  "focus-visible:outline-accent";

const dangerButtonClass =
  "inline-flex min-h-11 items-center justify-center rounded-btn border border-neg " +
  "px-4 text-ds-sm font-semibold text-neg focus-visible:outline focus-visible:outline-2 " +
  "focus-visible:outline-accent";

const pillClass =
  "flex min-h-11 cursor-pointer items-center justify-center rounded-btn border border-row " +
  "bg-input px-4 text-ds-base font-semibold text-ink peer-checked:border-accent " +
  "peer-checked:bg-accent peer-checked:text-accent-contrast peer-focus-visible:outline " +
  "peer-focus-visible:outline-2 peer-focus-visible:outline-accent";

/** How long "Undo" is offered after an expense is deleted. */
const UNDO_DELETE_MS = 10_000;

type Props = {
  group: Group | undefined;
  /**
   * Stores the new expense in the group, or a deleted one put back by Undo; an
   * expense whose id is already there is not added again. Throws when the
   * browser refuses to store it.
   */
  onAddExpense: (groupId: string, expense: Expense) => void;
  /** Replaces the matching expense in the group. Throws when the browser refuses to store it. */
  onEditExpense: (groupId: string, expense: Expense) => void;
  /** Removes the expense from the group. Throws when the browser refuses to store the change. */
  onDeleteExpense: (groupId: string, expenseId: string) => void;
  /** Adds a recorded payment to the group. Throws when the browser refuses to store it. */
  onRecordPayment: (groupId: string, settlement: Settlement) => void;
  /** Adds several recorded payments to the group at once. Throws when the browser refuses to store them. */
  onRecordPayments: (groupId: string, settlements: Settlement[]) => void;
  /** Removes a recorded payment from the group. Throws when the browser refuses to store the change. */
  onDeletePayment: (groupId: string, settlementId: string) => void;
  /** Removes the whole group and goes home. Throws when the browser refuses to store the change. */
  onDeleteGroup: (groupId: string) => void;
};

/** "Delete Lagos trip and its 2 expenses? This can't be undone." */
function deleteGroupQuestion(group: Group): string {
  const count = group.expenses.length;
  const expenses =
    count === 0 ? "" : count === 1 ? " and its 1 expense" : ` and its ${count} expenses`;
  return `Delete ${group.name}${expenses}? This can't be undone.`;
}

/** "Record 2 payments totalling ₦6,000.00?" */
function recordAllQuestion(payments: Payment[], currency: Group["currency"]): string {
  const total = payments.reduce((sum, payment) => sum + payment.amountMinor, 0);
  const count = payments.length === 1 ? "1 payment" : `${payments.length} payments`;
  return `Record ${count} totalling ${formatMoney(total, currency)}?`;
}

/**
 * True once something has been typed into the add form. A form left as it
 * opened is not kept, so coming back to it does not claim an expense was started.
 */
function draftStarted(draft: ExpenseDraft): boolean {
  return (
    draft.description.trim() !== "" ||
    draft.amount.trim() !== "" ||
    draft.note.trim() !== "" ||
    Object.values(draft.exactAmounts).some((part) => part.trim() !== "") ||
    Object.values(draft.weights).some((part) => part.trim() !== "")
  );
}

/**
 * The expense started in this group, if one was kept, with anyone since removed
 * from the group left out of it.
 */
function keptDraft(group: Group | undefined): ExpenseDraft | null {
  if (!group) return null;
  const draft = loadDraft(group.id);
  if (!draft) return null;
  const ids = new Set(group.people.map((person) => person.id));
  return {
    ...draft,
    paidBy: ids.has(draft.paidBy) ? draft.paidBy : (group.people[0]?.id ?? ""),
    splitBetween: draft.splitBetween.filter((id) => ids.has(id)),
  };
}

/** The `#/groups/<id>` screen: see who is owed and who owes, add an expense, see the expenses. */
export function GroupPage({
  group,
  onAddExpense,
  onEditExpense,
  onDeleteExpense,
  onRecordPayment,
  onRecordPayments,
  onDeletePayment,
  onDeleteGroup,
}: Props) {
  // The expense started here before the person last left the page, read once
  // so the add form opens with it.
  const [kept] = useState(() => keptDraft(group));
  // True while the form shows a kept expense, until it is added or discarded.
  const [showKeptNote, setShowKeptNote] = useState(kept !== null);
  const [description, setDescription] = useState(kept?.description ?? "");
  const [amount, setAmount] = useState(kept?.amount ?? "");
  const [date, setDate] = useState(() => kept?.date ?? calendarDate(new Date()));
  const [category, setCategory] = useState<string>(kept?.category ?? DEFAULT_CATEGORY);
  const [note, setNote] = useState(kept?.note ?? "");
  const [paidBy, setPaidBy] = useState(() => kept?.paidBy ?? group?.people[0]?.id ?? "");
  const [splitBetween, setSplitBetween] = useState<string[]>(
    () => kept?.splitBetween ?? group?.people.map((person) => person.id) ?? [],
  );
  const [splitMode, setSplitMode] = useState<SplitMode>(kept?.splitMode ?? "equal");
  // Person id → the part typed for them under "Exact amounts".
  const [exactAmounts, setExactAmounts] = useState<Record<string, string>>(
    kept?.exactAmounts ?? {},
  );
  // Person id → the shares or percentage typed for them under "By shares" or "By percent".
  const [weights, setWeights] = useState<Record<string, string>>(kept?.weights ?? {});
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [errors, setErrors] = useState<ExpenseDraftErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  // The one expense row asking "Delete this expense?", if any.
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // The expense deleted last, which "Undo" puts back, until the notice goes.
  const [lastDeleted, setLastDeleted] = useState<Expense | null>(null);
  // What the last "Record payment" did, read out because the line it was on goes away.
  const [paymentStatus, setPaymentStatus] = useState("");
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [confirmingRecordAll, setConfirmingRecordAll] = useState(false);
  // The "Record a payment" form: who paid, who was paid, and the amount typed.
  const [paymentFrom, setPaymentFrom] = useState(() => group?.people[0]?.id ?? "");
  const [paymentTo, setPaymentTo] = useState(() => group?.people[1]?.id ?? "");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentFormError, setPaymentFormError] = useState<string | null>(null);
  // What the last record or delete in "Payments" did, read out because a deleted row goes away.
  const [paymentsStatus, setPaymentsStatus] = useState("");
  const [deletePaymentError, setDeletePaymentError] = useState<string | null>(null);
  const [confirmingGroupDelete, setConfirmingGroupDelete] = useState(false);
  const [deleteGroupError, setDeleteGroupError] = useState<string | null>(null);
  // The summary text last copied, so "Summary copied" disappears once the
  // group changes and the clipboard no longer holds the current summary.
  const [copiedSummary, setCopiedSummary] = useState<string | null>(null);
  // True when the clipboard could not be used and the summary is shown instead.
  const [copyFailed, setCopyFailed] = useState(false);
  // What the expense list is narrowed to. Only the list: balances, settle-up
  // and totals always use every expense.
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<Category | "all">("all");
  const [personFilter, setPersonFilter] = useState<string>("all");
  // Where focus goes once the next render has put that element on the page,
  // because the delete controls it moves between replace one another.
  const focusAfterRender = useRef<string | null>(null);

  useEffect(() => {
    if (focusAfterRender.current === null) return;
    document.getElementById(focusAfterRender.current)?.focus();
    focusAfterRender.current = null;
  });

  // The "Deleted …" notice, and the chance to undo, last ten seconds. Deleting
  // another expense starts the ten seconds again, for that one.
  useEffect(() => {
    if (lastDeleted === null) return;
    const timer = window.setTimeout(() => setLastDeleted(null), UNDO_DELETE_MS);
    return () => window.clearTimeout(timer);
  }, [lastDeleted]);

  // Keeps what is typed in the add form, so leaving the page does not lose it.
  // Not while editing: the form then holds an expense that is already saved.
  const groupId = group?.id;
  useEffect(() => {
    if (groupId === undefined || editingExpense) return;
    const draft: ExpenseDraft = {
      description,
      amount,
      date,
      category,
      note,
      paidBy,
      splitBetween,
      splitMode,
      exactAmounts,
      weights,
    };
    if (draftStarted(draft)) saveDraft(groupId, draft);
    else clearDraft(groupId);
  }, [
    groupId,
    editingExpense,
    description,
    amount,
    date,
    category,
    note,
    paidBy,
    splitBetween,
    splitMode,
    exactAmounts,
    weights,
  ]);

  if (!group) return <GroupNotFound />;

  const peopleById = new Map(group.people.map((person) => [person.id, person.name]));
  // Balances move with recorded payments too, so a group whose only expense was
  // deleted after a payment still shows who is owed.
  const hasActivity = group.expenses.length > 0 || (group.settlements?.length ?? 0) > 0;
  const balances = computeBalances(group);
  const payments = settleUp(
    balances,
    group.people.map((person) => person.id),
  );

  const spending = spendingByPerson(group);

  const months = spendingByMonth(group);

  const recordedPayments = sortSettlements(group.settlements ?? []);

  const summary = groupSummary(group);

  const shownExpenses = filterExpenses(sortExpenses(group.expenses), {
    query: searchQuery,
    category: categoryFilter,
    person: personFilter,
  });

  function clearSearch() {
    setSearchQuery("");
    setCategoryFilter("all");
    setPersonFilter("all");
    // The "Clear search" button goes away, so focus returns to the search field.
    focusAfterRender.current = "expense-search";
  }

  // Ticked people in the group's order, which is the order their parts are listed in.
  const splitPeople = group.people.filter((person) => splitBetween.includes(person.id));
  const amountMinor = parseMoney(amount);
  const assignedMinor = splitPeople.reduce(
    (total, person) => total + (parseMoney(exactAmounts[person.id] ?? "") ?? 0),
    0,
  );
  const weighted = splitMode === "shares" || splitMode === "percent";
  // Counted after trimming, as `createExpense` counts it, so the number shown
  // says whether saving will be refused.
  const noteLeft = NOTE_MAX_LENGTH - note.trim().length;
  const weightsTotal = splitPeople.reduce((total, person) => {
    const typed = weights[person.id] ?? "";
    return total + ((splitMode === "shares" ? parseShares(typed) : parsePercentage(typed)) ?? 0);
  }, 0);

  async function copySummary() {
    if (!group) return;
    const text = groupSummary(group);
    setCopiedSummary(null);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      setCopiedSummary(text);
      setCopyFailed(false);
    } catch {
      setCopyFailed(true);
    }
  }

  // Phones with a share menu send the summary straight to a chat app; where
  // there is none, the summary is copied instead.
  const canShare = typeof navigator.share === "function";

  async function shareSummary() {
    if (!group) return;
    try {
      await navigator.share({ title: group.name, text: groupSummary(group) });
    } catch (error) {
      // The person closed the share menu: nothing went wrong, so say nothing.
      if (typeof error === "object" && error !== null && "name" in error) {
        if (error.name === "AbortError") return;
      }
      await copySummary();
    }
  }

  function toggleSplitPerson(personId: string) {
    setSplitBetween((current) =>
      current.includes(personId) ? current.filter((id) => id !== personId) : [...current, personId],
    );
  }

  function setExactAmount(personId: string, value: string) {
    setExactAmounts((current) => ({ ...current, [personId]: value }));
  }

  function setWeight(personId: string, value: string) {
    setWeights((current) => ({ ...current, [personId]: value }));
  }

  function resetForm(targetGroup: Group) {
    setShowKeptNote(false);
    setEditingExpense(null);
    setDescription("");
    setAmount("");
    setDate(calendarDate(new Date()));
    setCategory(DEFAULT_CATEGORY);
    setNote("");
    setPaidBy(targetGroup.people[0]?.id ?? "");
    setSplitBetween(targetGroup.people.map((person) => person.id));
    setSplitMode("equal");
    setExactAmounts({});
    setWeights({});
    setErrors({});
    setSaveError(null);
  }

  /** Puts `draft` in the form, for `editing` or (when null) as a new expense. */
  function fillForm(draft: ExpenseDraft, editing: Expense | null) {
    setConfirmingId(null);
    setDeleteError(null);
    setShowKeptNote(false);
    setEditingExpense(editing);
    setDescription(draft.description);
    setAmount(draft.amount);
    setDate(draft.date);
    setCategory(draft.category);
    setNote(draft.note);
    setPaidBy(draft.paidBy);
    setSplitBetween(draft.splitBetween);
    setSplitMode(draft.splitMode);
    setExactAmounts(draft.exactAmounts);
    setWeights(draft.weights);
    setErrors({});
    setSaveError(null);
    focusAfterRender.current = "expense-description";
  }

  function startEdit(expense: Expense) {
    fillForm(draftFromExpense(expense, expenseDate(expense)), expense);
  }

  // A new expense like this one, dated today, so a repeated cost is not typed again.
  function addAgain(expense: Expense) {
    fillForm(draftFromExpense(expense, calendarDate(new Date())), null);
  }

  function discardDraft() {
    if (!group) return;
    clearDraft(group.id);
    resetForm(group);
    // The note, and the button that had focus, are gone after the next render.
    focusAfterRender.current = "expense-description";
  }

  function cancelEdit() {
    if (!group || !editingExpense) return;
    const expenseId = editingExpense.id;
    resetForm(group);
    focusAfterRender.current = `edit-expense-${expenseId}`;
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!group) return;
    setSaveError(null);

    const draft = {
      description,
      amount,
      date,
      category,
      note,
      paidBy,
      splitBetween,
      splitMode,
      exactAmounts,
      weights,
    };
    const result = editingExpense
      ? updateExpense(draft, editingExpense, group)
      : createExpense(draft, group, newId);
    if (!result.ok) {
      setErrors(result.errors);
      if (result.errors.description) {
        document.getElementById("expense-description")?.focus();
      } else if (result.errors.amount) {
        document.getElementById("expense-amount")?.focus();
      } else if (result.errors.date) {
        document.getElementById("expense-date")?.focus();
      } else if (result.errors.category) {
        document.getElementById("expense-category")?.focus();
      } else if (result.errors.exactAmounts && splitPeople[0]) {
        document.getElementById(`exact-amount-${splitPeople[0].id}`)?.focus();
      } else if (result.errors.weights && splitPeople[0]) {
        document.getElementById(`weight-${splitPeople[0].id}`)?.focus();
      } else if (result.errors.note) {
        document.getElementById("expense-note")?.focus();
      }
      return;
    }

    setErrors({});
    try {
      if (editingExpense) {
        onEditExpense(group.id, result.expense);
      } else {
        onAddExpense(group.id, result.expense);
        clearDraft(group.id);
      }
      resetForm(group);
    } catch {
      setSaveError(
        editingExpense
          ? "Your changes were not saved: this browser refused to store them. Allow this site " +
              "to store data (it is turned off in some private windows), then save again."
          : "Your expense was not saved: this browser refused to store it. Allow this site to " +
              "store data (it is turned off in some private windows), then save again.",
      );
    }
  }

  function askToDelete(expenseId: string) {
    setDeleteError(null);
    setConfirmingId(expenseId);
    focusAfterRender.current = `cancel-delete-${expenseId}`;
  }

  function cancelDelete(expenseId: string) {
    setConfirmingId(null);
    focusAfterRender.current = `delete-expense-${expenseId}`;
  }

  function confirmDelete(expenseId: string) {
    if (!group) return;
    const deleted = group.expenses.find((expense) => expense.id === expenseId) ?? null;
    try {
      onDeleteExpense(group.id, expenseId);
      setDeleteError(null);
      setConfirmingId(null);
      setLastDeleted(deleted);
      if (editingExpense?.id === expenseId) {
        resetForm(group);
      }
      focusAfterRender.current = "expenses-heading";
    } catch {
      setDeleteError(
        "The expense was not deleted: this browser refused to store the change. Allow this " +
          "site to store data (it is turned off in some private windows), then delete it again.",
      );
    }
  }

  function undoDelete() {
    if (!group || !lastDeleted) return;
    try {
      // Saved the way a new expense is, which leaves out one already there.
      onAddExpense(group.id, lastDeleted);
      setDeleteError(null);
      setLastDeleted(null);
      // The Undo button that had focus goes away with the notice.
      focusAfterRender.current = "expenses-heading";
    } catch {
      setDeleteError(
        "The expense was not put back: this browser refused to store it. Allow this site to " +
          "store data (it is turned off in some private windows), then press Undo again.",
      );
    }
  }

  function recordPayment(payment: Payment) {
    if (!group) return;
    const result = recordSettlement(group, payment, newId, new Date());
    const settlement = result.ok ? result.group.settlements?.at(-1) : undefined;
    if (!settlement) {
      setPaymentStatus("");
      setPaymentError(result.ok ? null : result.error);
      return;
    }
    const fromName = peopleById.get(payment.from) ?? "Someone";
    const toName = peopleById.get(payment.to) ?? "Someone";
    try {
      onRecordPayment(group.id, settlement);
      setPaymentError(null);
      setPaymentStatus(
        `Recorded: ${fromName} paid ${toName} ${formatMoney(payment.amountMinor, group.currency)}.`,
      );
      // The line, and the button that had focus, are gone after the next render.
      focusAfterRender.current = "settle-up-heading";
    } catch {
      setPaymentStatus("");
      setPaymentError(
        "The payment was not recorded: this browser refused to store it. Allow this site to " +
          "store data (it is turned off in some private windows), then record it again.",
      );
    }
  }

  function askToRecordAll() {
    setPaymentError(null);
    setConfirmingRecordAll(true);
    focusAfterRender.current = "cancel-record-all";
  }

  function cancelRecordAll() {
    setConfirmingRecordAll(false);
    focusAfterRender.current = "record-all-payments";
  }

  function confirmRecordAll() {
    if (!group) return;
    const recorded = group.settlements?.length ?? 0;
    const added = recordAllSettlements(group, newId, new Date()).settlements?.slice(recorded) ?? [];
    setConfirmingRecordAll(false);
    if (added.length === 0) return;
    try {
      onRecordPayments(group.id, added);
      setPaymentError(null);
      setPaymentStatus(
        added.length === 1 ? "Recorded 1 payment." : `Recorded ${added.length} payments.`,
      );
      // The plan, and the button that had focus, are gone after the next render.
      focusAfterRender.current = "settle-up-heading";
    } catch {
      setPaymentStatus("");
      setPaymentError(
        "The payments were not recorded: this browser refused to store them. Allow this site " +
          "to store data (it is turned off in some private windows), then record them again.",
      );
      focusAfterRender.current = "record-all-payments";
    }
  }

  /** "Chi paid Ada ₦1,000.00", as the list and its announcements say it. */
  function paidText(settlement: Settlement, currency: Group["currency"]): string {
    const fromName = peopleById.get(settlement.from) ?? "Someone";
    const toName = peopleById.get(settlement.to) ?? "Someone";
    return `${fromName} paid ${toName} ${formatMoney(settlement.amountMinor, currency)}`;
  }

  function submitPayment(event: FormEvent) {
    event.preventDefault();
    if (!group) return;
    setPaymentsStatus("");
    const draft = { from: paymentFrom, to: paymentTo, amount: paymentAmount };
    const result = recordTypedSettlement(group, draft, newId, new Date());
    const settlement = result.ok ? result.group.settlements?.at(-1) : undefined;
    if (!settlement) {
      setPaymentFormError(result.ok ? null : result.error);
      return;
    }
    try {
      onRecordPayment(group.id, settlement);
      setPaymentFormError(null);
      setPaymentAmount("");
      setPaymentsStatus(`Recorded: ${paidText(settlement, group.currency)}.`);
    } catch {
      setPaymentFormError(
        "The payment was not recorded: this browser refused to store it. Allow this site to " +
          "store data (it is turned off in some private windows), then record it again.",
      );
    }
  }

  function deletePayment(settlement: Settlement) {
    if (!group) return;
    try {
      onDeletePayment(group.id, settlement.id);
      setDeletePaymentError(null);
      setPaymentsStatus(`Deleted: ${paidText(settlement, group.currency)}.`);
      // The button that had focus goes away with its row.
      focusAfterRender.current = "payments-heading";
    } catch {
      setPaymentsStatus("");
      setDeletePaymentError(
        "The payment was not deleted: this browser refused to store the change. Allow this " +
          "site to store data (it is turned off in some private windows), then delete it again.",
      );
    }
  }

  function askToDeleteGroup() {
    setDeleteGroupError(null);
    setConfirmingGroupDelete(true);
    focusAfterRender.current = "cancel-delete-group";
  }

  function cancelDeleteGroup() {
    setConfirmingGroupDelete(false);
    focusAfterRender.current = "delete-group";
  }

  function confirmDeleteGroup() {
    if (!group) return;
    try {
      onDeleteGroup(group.id);
    } catch {
      setDeleteGroupError(
        "The group was not deleted: this browser refused to store the change. Allow this " +
          "site to store data (it is turned off in some private windows), then delete it again.",
      );
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col gap-6 px-6 py-12">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <p className="text-ds-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Fairshare
          </p>
          <div className="flex items-center gap-2">
            <a
              href={`#/groups/${encodeURIComponent(group.id)}/settings`}
              className={secondaryLinkClass}
            >
              Settings
            </a>
            <a href="#/" className={secondaryLinkClass}>
              All groups
            </a>
          </div>
        </div>
        <div>
          <h1 className="font-heading text-3xl text-ink">{group.name}</h1>
          <p className="mt-1 text-ds-sm text-muted">
            <span>{group.people.map((person) => person.name).join(", ")}</span>
            <span aria-hidden="true"> · </span>
            <span>{group.currency}</span>
          </p>
        </div>
      </header>

      <section aria-labelledby="balances-heading" className="flex flex-col gap-3">
        <h2 id="balances-heading" className="font-heading text-lg text-ink">
          Balances
        </h2>
        {!hasActivity ? (
          <div
            data-testid="balances-empty"
            className="rounded-card border border-default bg-surface p-card"
          >
            <p className="text-ds-base font-semibold text-ink">No expenses yet</p>
            <p className="mt-1 text-ds-sm text-muted">
              Add an expense below to see who is owed and who owes.
            </p>
          </div>
        ) : (
          <ul
            data-testid="balances-list"
            className="divide-y divide-row rounded-card border border-default bg-surface"
          >
            {group.people.map((person) => {
              const balance = balances.get(person.id) ?? 0;
              return (
                <li
                  key={person.id}
                  className="flex items-center justify-between gap-4 px-card py-1"
                >
                  <a
                    href={`#/groups/${encodeURIComponent(group.id)}/people/${encodeURIComponent(person.id)}`}
                    className={
                      "inline-flex min-h-11 min-w-0 items-center break-words text-ds-base " +
                      "font-semibold text-ink underline decoration-accent underline-offset-4 " +
                      "focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                    }
                  >
                    {person.name}
                  </a>{" "}
                  {balance > 0 ? (
                    <span className="shrink-0 text-ds-base text-pos">
                      is owed {formatMoney(balance, group.currency)}
                    </span>
                  ) : balance < 0 ? (
                    <span className="shrink-0 text-ds-base text-neg">
                      owes {formatMoney(-balance, group.currency)}
                    </span>
                  ) : (
                    <span className="shrink-0 text-ds-base text-muted">is settled up</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {group.expenses.length > 0 && (
        <section aria-labelledby="paid-and-shares-heading" className="flex flex-col gap-3">
          <h2 id="paid-and-shares-heading" className="font-heading text-lg text-ink">
            Paid and shares
          </h2>
          <ul
            data-testid="paid-and-shares-list"
            className="divide-y divide-row rounded-card border border-default bg-surface"
          >
            {spending.map((entry) => {
              const name = peopleById.get(entry.personId);
              if (name === undefined) return null;
              return (
                <li
                  key={entry.personId}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-card py-3"
                >
                  <span className="min-w-0 break-words text-ds-base font-semibold text-ink">
                    {name}
                  </span>{" "}
                  <span className="flex shrink-0 gap-4 text-ds-sm">
                    <span>
                      <span className="text-muted">Paid</span>{" "}
                      <span className="text-ink">
                        {formatMoney(entry.paidMinor, group.currency)}
                      </span>
                    </span>{" "}
                    <span>
                      <span className="text-muted">Share</span>{" "}
                      <span className="text-ink">
                        {formatMoney(entry.shareMinor, group.currency)}
                      </span>
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {months.length > 1 && (
        <section aria-labelledby="by-month-heading" className="flex flex-col gap-3">
          <h2 id="by-month-heading" className="font-heading text-lg text-ink">
            By month
          </h2>
          <ul
            data-testid="by-month-list"
            className="divide-y divide-row rounded-card border border-default bg-surface"
          >
            {months.map((entry) => (
              <li key={entry.month} className="px-card py-3">
                <p className="text-ds-base text-ink">
                  <span className="font-semibold">{formatMonth(entry.month)}</span> —{" "}
                  {formatMoney(entry.totalMinor, group.currency)}
                </p>
                <p className="mt-1 text-ds-sm text-muted">{expenseCount(entry.count)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="settle-up-heading" className="flex flex-col gap-3">
        <h2
          id="settle-up-heading"
          tabIndex={-1}
          className="font-heading text-lg text-ink focus:outline-none"
        >
          Settle up
        </h2>
        {/* Kept on the page while empty, so screen readers announce it when it fills. */}
        <p aria-live="polite" className="text-ds-sm text-muted empty:sr-only">
          {paymentStatus}
        </p>
        {paymentError && (
          <p role="alert" className="rounded-card border border-neg bg-surface p-card text-neg">
            {paymentError}
          </p>
        )}
        {payments.length === 0 ? (
          <div
            data-testid="settle-empty"
            className="rounded-card border border-default bg-surface p-card"
          >
            <p className="text-ds-base font-semibold text-ink">Everyone is settled up</p>
            <p className="mt-1 text-ds-sm text-muted">
              {!hasActivity
                ? "Add an expense below to see who should pay whom."
                : "All balances are zero, so no payments are needed."}
            </p>
          </div>
        ) : (
          <ul
            data-testid="settle-list"
            className="divide-y divide-row rounded-card border border-default bg-surface"
          >
            {payments.map((payment) => {
              const fromName = peopleById.get(payment.from) ?? "Someone";
              const toName = peopleById.get(payment.to) ?? "Someone";
              return (
                <li
                  key={`${payment.from}-${payment.to}`}
                  className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 px-card py-3"
                >
                  <span
                    data-testid="settle-payment"
                    className="flex min-w-0 flex-1 basis-full items-baseline justify-between gap-4"
                  >
                    <span className="min-w-0 break-words text-ds-base text-ink">
                      <span className="font-semibold">{fromName}</span>{" "}
                      <span className="text-muted">pays</span>{" "}
                      <span className="font-semibold">{toName}</span>
                    </span>{" "}
                    <span className="shrink-0 text-ds-base font-semibold text-accent">
                      {formatMoney(payment.amountMinor, group.currency)}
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
        {payments.length > 0 &&
          (confirmingRecordAll ? (
            <div
              role="group"
              aria-labelledby="confirm-record-all"
              className="flex flex-col gap-3 rounded-card border border-default bg-surface p-card"
            >
              <p id="confirm-record-all" className="text-ds-sm font-semibold text-ink">
                {recordAllQuestion(payments, group.currency)}
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={confirmRecordAll} className={primaryButtonClass}>
                  Record all
                </button>
                <button
                  type="button"
                  id="cancel-record-all"
                  onClick={cancelRecordAll}
                  className={secondaryLinkClass}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div>
              <button
                type="button"
                id="record-all-payments"
                onClick={askToRecordAll}
                className={secondaryLinkClass}
              >
                Record all payments
              </button>
            </div>
          ))}
        {group.expenses.length > 0 && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {canShare ? (
                <button type="button" onClick={shareSummary} className={secondaryLinkClass}>
                  Share summary
                </button>
              ) : (
                <button type="button" onClick={copySummary} className={secondaryLinkClass}>
                  Copy summary
                </button>
              )}
              <p role="status" className="text-ds-sm text-muted">
                {copiedSummary === summary
                  ? "Summary copied"
                  : copyFailed
                    ? "Could not copy. Select the summary below and copy it yourself."
                    : ""}
              </p>
            </div>
            {copyFailed && (
              <div className="flex flex-col gap-2">
                <label htmlFor="settle-summary" className="text-ds-sm font-semibold text-ink">
                  Summary
                </label>
                <textarea
                  id="settle-summary"
                  readOnly
                  value={summary}
                  rows={summary.split("\n").length}
                  onFocus={(event) => event.currentTarget.select()}
                  className={inputClass}
                />
              </div>
            )}
          </div>
        )}
      </section>

      <section aria-labelledby="payments-heading" className="flex flex-col gap-3">
        <h2
          id="payments-heading"
          tabIndex={-1}
          className="font-heading text-lg text-ink focus:outline-none"
        >
          Payments
        </h2>
        {/* Kept on the page while empty, so screen readers announce it when it fills. */}
        <p aria-live="polite" className="text-ds-sm text-muted empty:sr-only">
          {paymentsStatus}
        </p>
        {deletePaymentError && (
          <p role="alert" className="rounded-card border border-neg bg-surface p-card text-neg">
            {deletePaymentError}
          </p>
        )}
        {recordedPayments.length === 0 ? (
          <div
            data-testid="payments-empty"
            className="rounded-card border border-default bg-surface p-card"
          >
            <p className="text-ds-base font-semibold text-ink">No payments recorded yet.</p>
            <p className="mt-1 text-ds-sm text-muted">
              When someone pays another person back, record it below to update the balances.
            </p>
          </div>
        ) : (
          <ul
            data-testid="payments-list"
            className="divide-y divide-row rounded-card border border-default bg-surface"
          >
            {recordedPayments.map((settlement) => {
              const fromName = peopleById.get(settlement.from) ?? "Someone";
              const toName = peopleById.get(settlement.to) ?? "Someone";
              return (
                <li
                  key={settlement.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-card py-3"
                >
                  <div className="min-w-0">
                    <p data-testid="payment" className="break-words text-ds-base text-ink">
                      <span className="font-semibold">{fromName}</span>{" "}
                      <span className="text-muted">paid</span>{" "}
                      <span className="font-semibold">{toName}</span>{" "}
                      <span className="font-semibold">
                        {formatMoney(settlement.amountMinor, group.currency)}
                      </span>
                    </p>
                    <p className="text-ds-sm text-muted">
                      <time dateTime={settlement.date}>{formatCalendarDate(settlement.date)}</time>
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete payment: ${fromName} paid ${toName}`}
                    onClick={() => deletePayment(settlement)}
                    className={secondaryLinkClass}
                  >
                    Delete
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <form
          noValidate
          onSubmit={submitPayment}
          aria-labelledby="record-payment-heading"
          className="flex flex-col gap-4 rounded-card border border-default bg-surface p-card"
        >
          <h3 id="record-payment-heading" className="font-heading text-base text-ink">
            Record a payment
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <label htmlFor="payment-from" className="block text-ds-sm font-semibold text-ink">
                From
              </label>
              <select
                id="payment-from"
                value={paymentFrom}
                onChange={(e) => setPaymentFrom(e.target.value)}
                aria-invalid={paymentFormError ? true : undefined}
                aria-describedby={paymentFormError ? "payment-form-error" : undefined}
                className={inputClass}
              >
                {group.people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <label htmlFor="payment-to" className="block text-ds-sm font-semibold text-ink">
                To
              </label>
              <select
                id="payment-to"
                value={paymentTo}
                onChange={(e) => setPaymentTo(e.target.value)}
                aria-invalid={paymentFormError ? true : undefined}
                aria-describedby={paymentFormError ? "payment-form-error" : undefined}
                className={inputClass}
              >
                {group.people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-2">
            {/* Named "Payment amount" so it is not mistaken for the expense's "Amount". */}
            <label htmlFor="payment-amount" className="block text-ds-sm font-semibold text-ink">
              <span className="sr-only">Payment </span>Amount
            </label>
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base text-muted"
              >
                {currencySymbol(group.currency)}
              </span>
              <input
                id="payment-amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                aria-invalid={paymentFormError ? true : undefined}
                aria-describedby={paymentFormError ? "payment-form-error" : undefined}
                className={`${inputClass} pl-8`}
              />
            </div>
          </div>
          <div>
            <button type="submit" className={primaryButtonClass}>
              Record a payment
            </button>
          </div>
          {paymentFormError && (
            <p id="payment-form-error" role="alert" className="text-ds-sm text-neg">
              {paymentFormError}
            </p>
          )}
        </form>
      </section>

      <section
        aria-labelledby="add-expense-heading"
        className="rounded-card border border-default bg-surface p-card"
      >
        <h2 id="add-expense-heading" className="mb-4 font-heading text-lg text-ink">
          {editingExpense ? "Edit expense" : "Add expense"}
        </h2>

        {showKeptNote && (
          <div
            data-testid="kept-draft"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-card border border-row bg-input p-card"
          >
            <p className="text-ds-sm text-ink">We kept the expense you started.</p>
            <button type="button" onClick={discardDraft} className={secondaryLinkClass}>
              Discard
            </button>
          </div>
        )}

        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          <div className="space-y-2">
            <label
              htmlFor="expense-description"
              className="block text-ds-sm font-semibold text-ink"
            >
              Description
            </label>
            <input
              id="expense-description"
              type="text"
              autoComplete="off"
              placeholder="e.g. Dinner"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              aria-invalid={errors.description ? true : undefined}
              aria-describedby={errors.description ? "expense-description-error" : undefined}
              className={inputClass}
            />
            {errors.description && (
              <p id="expense-description-error" role="alert" className="text-ds-sm text-neg">
                {errors.description}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label htmlFor="expense-amount" className="block text-ds-sm font-semibold text-ink">
              Amount
            </label>
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base text-muted"
              >
                {currencySymbol(group.currency)}
              </span>
              <input
                id="expense-amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-invalid={errors.amount ? true : undefined}
                aria-describedby={errors.amount ? "expense-amount-error" : undefined}
                className={`${inputClass} pl-8`}
              />
            </div>
            {errors.amount && (
              <p id="expense-amount-error" role="alert" className="text-ds-sm text-neg">
                {errors.amount}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label htmlFor="expense-date" className="block text-ds-sm font-semibold text-ink">
              Date
            </label>
            <input
              id="expense-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-invalid={errors.date ? true : undefined}
              aria-describedby={errors.date ? "expense-date-error" : undefined}
              className={inputClass}
            />
            {errors.date && (
              <p id="expense-date-error" role="alert" className="text-ds-sm text-neg">
                {errors.date}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label htmlFor="expense-category" className="block text-ds-sm font-semibold text-ink">
              Category
            </label>
            <select
              id="expense-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-invalid={errors.category ? true : undefined}
              aria-describedby={errors.category ? "expense-category-error" : undefined}
              className={inputClass}
            >
              {CATEGORIES.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            {errors.category && (
              <p id="expense-category-error" role="alert" className="text-ds-sm text-neg">
                {errors.category}
              </p>
            )}
          </div>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-ds-sm font-semibold text-ink">Paid by</legend>
            <div className="flex flex-wrap gap-2">
              {group.people.map((person) => (
                <label key={person.id} className="block">
                  <input
                    type="radio"
                    name="paidBy"
                    value={person.id}
                    checked={paidBy === person.id}
                    onChange={() => setPaidBy(person.id)}
                    className="peer sr-only"
                  />
                  <span className={pillClass}>{person.name}</span>
                </label>
              ))}
            </div>
            {errors.paidBy && (
              <p id="paid-by-error" role="alert" className="text-ds-sm text-neg">
                {errors.paidBy}
              </p>
            )}
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-ds-sm font-semibold text-ink">For whom</legend>
            <div className="flex flex-wrap gap-2">
              {group.people.map((person) => (
                <label key={person.id} className="block">
                  <input
                    type="checkbox"
                    value={person.id}
                    checked={splitBetween.includes(person.id)}
                    onChange={() => toggleSplitPerson(person.id)}
                    className="peer sr-only"
                  />
                  <span className={pillClass}>{person.name}</span>
                </label>
              ))}
            </div>
            {errors.splitBetween && (
              <p id="split-between-error" role="alert" className="text-ds-sm text-neg">
                {errors.splitBetween}
              </p>
            )}
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-ds-sm font-semibold text-ink">How to split</legend>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["equal", "Equally"],
                  ["exact", "Exact amounts"],
                  ["shares", "By shares"],
                  ["percent", "By percent"],
                ] as const
              ).map(([mode, label]) => (
                <label key={mode} className="block">
                  <input
                    type="radio"
                    name="splitMode"
                    value={mode}
                    checked={splitMode === mode}
                    onChange={() => setSplitMode(mode)}
                    className="peer sr-only"
                  />
                  <span className={pillClass}>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {splitMode === "exact" && (
            <fieldset className="space-y-3">
              <legend className="mb-2 text-ds-sm font-semibold text-ink">
                Each person&apos;s part
              </legend>
              {splitPeople.length === 0 ? (
                <p className="text-ds-sm text-muted">
                  Tick at least one person under For whom to enter their part.
                </p>
              ) : (
                splitPeople.map((person) => (
                  <div key={person.id} className="flex items-center gap-3">
                    <label
                      htmlFor={`exact-amount-${person.id}`}
                      className="min-w-0 flex-1 break-words text-ds-base text-ink"
                    >
                      {person.name}
                    </label>
                    <div className="relative w-40 shrink-0">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base text-muted"
                      >
                        {currencySymbol(group.currency)}
                      </span>
                      <input
                        id={`exact-amount-${person.id}`}
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="0.00"
                        value={exactAmounts[person.id] ?? ""}
                        onChange={(e) => setExactAmount(person.id, e.target.value)}
                        aria-invalid={errors.exactAmounts ? true : undefined}
                        aria-describedby={
                          errors.exactAmounts ? "exact-amounts-error" : "left-to-assign"
                        }
                        className={`${inputClass} pl-8`}
                      />
                    </div>
                  </div>
                ))
              )}
              {splitPeople.length > 0 && (
                <p id="left-to-assign" className="text-ds-sm text-muted">
                  {amountMinor === null
                    ? "Enter the amount above to see what is left to assign."
                    : assignedMinor > amountMinor
                      ? `${formatMoney(assignedMinor - amountMinor, group.currency)} more than ` +
                        "the amount is assigned. Lower someone's part."
                      : `Left to assign: ${formatMoney(amountMinor - assignedMinor, group.currency)}`}
                </p>
              )}
              {errors.exactAmounts && (
                <p id="exact-amounts-error" role="alert" className="text-ds-sm text-neg">
                  {errors.exactAmounts}
                </p>
              )}
            </fieldset>
          )}

          {weighted && (
            <fieldset className="space-y-3">
              <legend className="mb-2 text-ds-sm font-semibold text-ink">
                {splitMode === "shares" ? "Each person's shares" : "Each person's percentage"}
              </legend>
              {splitPeople.length === 0 ? (
                <p className="text-ds-sm text-muted">
                  {splitMode === "shares"
                    ? "Tick at least one person under For whom to give them shares."
                    : "Tick at least one person under For whom to give them a percentage."}
                </p>
              ) : (
                splitPeople.map((person) => (
                  <div key={person.id} className="flex items-center gap-3">
                    <label
                      htmlFor={`weight-${person.id}`}
                      className="min-w-0 flex-1 break-words text-ds-base text-ink"
                    >
                      {person.name}
                    </label>
                    <div className="relative w-28 shrink-0">
                      <input
                        id={`weight-${person.id}`}
                        type="text"
                        inputMode={splitMode === "shares" ? "numeric" : "decimal"}
                        autoComplete="off"
                        placeholder="0"
                        value={weights[person.id] ?? ""}
                        onChange={(e) => setWeight(person.id, e.target.value)}
                        aria-invalid={errors.weights ? true : undefined}
                        aria-describedby={errors.weights ? "weights-error" : "weights-total"}
                        className={`${inputClass} ${splitMode === "percent" ? "pr-8" : ""}`}
                      />
                      {splitMode === "percent" && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-base text-muted"
                        >
                          %
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
              {splitPeople.length > 0 && (
                <p id="weights-total" className="text-ds-sm text-muted">
                  {splitMode === "shares"
                    ? `${weightsTotal} ${weightsTotal === 1 ? "share" : "shares"} in total`
                    : `Total: ${formatPercentage(weightsTotal)}% of 100%`}
                </p>
              )}
              {errors.weights && (
                <p id="weights-error" role="alert" className="text-ds-sm text-neg">
                  {errors.weights}
                </p>
              )}
            </fieldset>
          )}

          <div className="space-y-2">
            <label htmlFor="expense-note" className="block text-ds-sm font-semibold text-ink">
              Note
            </label>
            <textarea
              id="expense-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              aria-invalid={errors.note ? true : undefined}
              aria-describedby={
                errors.note ? "expense-note-left expense-note-error" : "expense-note-left"
              }
              className={inputClass}
            />
            <p
              id="expense-note-left"
              className={`text-ds-sm ${noteLeft < 0 ? "text-neg" : "text-muted"}`}
            >
              {noteLeft >= 0
                ? `${noteLeft} ${noteLeft === 1 ? "character" : "characters"} left`
                : `${-noteLeft} ${noteLeft === -1 ? "character" : "characters"} too many`}
            </p>
            {errors.note && (
              <p id="expense-note-error" role="alert" className="text-ds-sm text-neg">
                {errors.note}
              </p>
            )}
          </div>

          {saveError && (
            <p role="alert" className="rounded-card border border-neg bg-surface p-card text-neg">
              {saveError}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="submit"
              className={`${primaryButtonClass} ${editingExpense ? "flex-1" : "w-full"}`}
            >
              {editingExpense ? "Save changes" : "Add expense"}
            </button>
            {editingExpense && (
              <button type="button" onClick={cancelEdit} className={secondaryLinkClass}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section aria-labelledby="expenses-heading" className="flex flex-col gap-3">
        <h2
          id="expenses-heading"
          tabIndex={-1}
          className="font-heading text-lg text-ink focus:outline-none"
        >
          Expenses
        </h2>
        {deleteError && (
          <p role="alert" className="rounded-card border border-neg bg-surface p-card text-neg">
            {deleteError}
          </p>
        )}
        {/* Always on the page, so the notice is read out when it appears. */}
        <div
          className={
            lastDeleted
              ? "flex flex-wrap items-center justify-between gap-3 rounded-card border " +
                "border-default bg-surface p-card"
              : "sr-only"
          }
        >
          <p role="status" className="text-ds-sm text-ink">
            {lastDeleted ? `Deleted “${lastDeleted.description}”.` : ""}
          </p>
          {lastDeleted && (
            <button type="button" onClick={undoDelete} className={secondaryLinkClass}>
              Undo
            </button>
          )}
        </div>
        {group.expenses.length > 0 && (
          <div role="search" aria-label="Expenses" className="grid grid-cols-2 gap-3">
            <div className="col-span-2 space-y-2">
              <label htmlFor="expense-search" className="block text-ds-sm font-semibold text-ink">
                Search expenses
              </label>
              <input
                id="expense-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoComplete="off"
                className={inputClass}
              />
            </div>
            <div className="space-y-2">
              <label
                htmlFor="expense-category-filter"
                className="block text-ds-sm font-semibold text-ink"
              >
                Filter by category
              </label>
              <select
                id="expense-category-filter"
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(isCategory(e.target.value) ? e.target.value : "all")
                }
                className={inputClass}
              >
                <option value="all">All categories</option>
                {CATEGORIES.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <label
                htmlFor="expense-person-filter"
                className="block text-ds-sm font-semibold text-ink"
              >
                Filter by person
              </label>
              <select
                id="expense-person-filter"
                value={personFilter}
                onChange={(e) => setPersonFilter(e.target.value)}
                className={inputClass}
              >
                <option value="all">Everyone</option>
                {group.people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        {group.expenses.length === 0 ? (
          <div
            data-testid="expenses-empty"
            className="rounded-card border border-default bg-surface p-card"
          >
            <p className="text-ds-base font-semibold text-ink">No expenses yet</p>
            <p className="mt-1 text-ds-sm text-muted">
              Add the first expense above to record who paid and who it was for.
            </p>
          </div>
        ) : shownExpenses.length === 0 ? (
          <div
            data-testid="expenses-no-match"
            className="flex flex-col items-start gap-3 rounded-card border border-default bg-surface p-card"
          >
            <div>
              <p className="text-ds-base font-semibold text-ink">No expenses match.</p>
              <p className="mt-1 text-ds-sm text-muted">
                Try other words, another category or another person, or clear the search to see
                every expense.
              </p>
            </div>
            <button type="button" onClick={clearSearch} className={secondaryLinkClass}>
              Clear search
            </button>
          </div>
        ) : (
          <ul
            data-testid="expenses-list"
            className="divide-y divide-row rounded-card border border-default bg-surface"
          >
            {shownExpenses.map((expense) => {
              const day = expenseDate(expense);
              const payerName = peopleById.get(expense.paidBy) ?? "Someone";
              const splitNames = expense.splitBetween
                .map((id) => peopleById.get(id))
                .filter((name): name is string => name !== undefined);
              const splitText =
                splitNames.length === 0
                  ? "for unknown people"
                  : splitNames.length === group.people.length
                    ? `for everyone (${peopleCount(group.people.length)})`
                    : `for ${splitNames.join(", ")}`;
              return (
                <li key={expense.id} className="flex flex-col gap-3 px-card py-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="break-words text-ds-base font-semibold text-ink">
                        {expense.description}
                      </p>
                      <p className="text-ds-sm text-muted">
                        <time dateTime={day} className="text-ink">
                          {formatCalendarDate(day)}
                        </time>
                        <span aria-hidden="true"> · </span>
                        <span className="text-ink">{expenseCategory(expense)}</span>
                        <span aria-hidden="true"> · </span>
                        Paid by <span className="text-ink">{payerName}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{splitText}</span>
                      </p>
                      {expense.note && (
                        <p className="whitespace-pre-line break-words text-ds-sm text-muted">
                          {expense.note}
                        </p>
                      )}
                    </div>
                    <p className="shrink-0 text-ds-base font-semibold text-ink">
                      {formatMoney(expense.amountMinor, group.currency)}
                    </p>
                  </div>
                  {confirmingId === expense.id ? (
                    <div
                      role="group"
                      aria-labelledby={`confirm-delete-${expense.id}`}
                      className="flex flex-wrap items-center justify-end gap-2"
                    >
                      <p
                        id={`confirm-delete-${expense.id}`}
                        className="mr-auto text-ds-sm font-semibold text-ink"
                      >
                        Delete this expense?
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => confirmDelete(expense.id)}
                          className={dangerButtonClass}
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          id={`cancel-delete-${expense.id}`}
                          onClick={() => cancelDelete(expense.id)}
                          className={secondaryLinkClass}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        id={`edit-expense-${expense.id}`}
                        aria-label={`Edit ${expense.description}`}
                        onClick={() => startEdit(expense)}
                        className={secondaryLinkClass}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        aria-label={`Add again: ${expense.description}`}
                        onClick={() => addAgain(expense)}
                        className={secondaryLinkClass}
                      >
                        Add again
                      </button>
                      <button
                        type="button"
                        id={`delete-expense-${expense.id}`}
                        aria-label={`Delete ${expense.description}`}
                        onClick={() => askToDelete(expense.id)}
                        className={secondaryLinkClass}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="danger-zone-heading"
        className="rounded-card border border-default bg-surface p-card"
      >
        <h2 id="danger-zone-heading" className="font-heading text-lg text-ink">
          Danger zone
        </h2>
        <p className="mb-4 mt-1 text-ds-sm text-muted">
          Deleting this group removes it and all its expenses from this device.
        </p>
        {deleteGroupError && (
          <p
            role="alert"
            className="mb-4 rounded-card border border-neg bg-surface p-card text-neg"
          >
            {deleteGroupError}
          </p>
        )}
        {confirmingGroupDelete ? (
          <div role="group" aria-labelledby="confirm-delete-group" className="flex flex-col gap-3">
            <p id="confirm-delete-group" className="text-ds-sm font-semibold text-ink">
              {deleteGroupQuestion(group)}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={confirmDeleteGroup} className={dangerButtonClass}>
                Delete group
              </button>
              <button
                type="button"
                id="cancel-delete-group"
                onClick={cancelDeleteGroup}
                className={secondaryLinkClass}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            id="delete-group"
            onClick={askToDeleteGroup}
            className={dangerButtonClass}
          >
            Delete group
          </button>
        )}
      </section>
    </main>
  );
}
