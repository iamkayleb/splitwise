import { useEffect, useRef, useState, type ChangeEvent } from "react";

import { GroupPage } from "./components/GroupPage";
import { GroupSettings, type SaveOptions } from "./components/GroupSettings";
import { NewGroup } from "./components/NewGroup";
import { PersonPage } from "./components/PersonPage";
import { isSettled } from "./lib/balances";
import { calendarDate } from "./lib/dates";
import { removeExpense, restoreExpense } from "./lib/expenses";
import {
  exampleGroup,
  groupCount,
  peopleCount,
  removeGroup,
  type Expense,
  type Group,
  type Settlement,
} from "./lib/groups";
import { newId } from "./lib/id";
import { formatMoney } from "./lib/money";
import { removeSettlement } from "./lib/settlements";
import {
  clearAllData,
  loadGroups,
  loadLastGroupId,
  parseGroupsJson,
  saveGroups,
  saveLastGroupId,
  serializeGroups,
} from "./lib/storage";
import { expenseCount, groupTotalMinor } from "./lib/totals";

type Route =
  | { screen: "home" }
  | { screen: "new" }
  | { screen: "group"; id: string }
  | { screen: "settings"; id: string }
  | { screen: "person"; id: string; personId: string };

function decodeId(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * Hash routes (`#/new`, `#/groups/<id>`, `#/groups/<id>/settings`,
 * `#/groups/<id>/people/<personId>`), so every
 * screen works under the GitHub Pages sub-path without a server to rewrite
 * URLs. Anything unrecognised is home, which always offers a next step.
 */
function currentRoute(): Route {
  const hash = window.location.hash;
  if (hash === "#/new") return { screen: "new" };
  const personMatch = /^#\/groups\/([^/]+)\/people\/([^/]+)$/.exec(hash);
  if (personMatch && personMatch[1] && personMatch[2]) {
    return { screen: "person", id: decodeId(personMatch[1]), personId: decodeId(personMatch[2]) };
  }
  const settingsMatch = /^#\/groups\/(.+)\/settings$/.exec(hash);
  if (settingsMatch && settingsMatch[1]) {
    return { screen: "settings", id: decodeId(settingsMatch[1]) };
  }
  const match = /^#\/groups\/(.+)$/.exec(hash);
  if (match && match[1]) {
    return { screen: "group", id: decodeId(match[1]) };
  }
  return { screen: "home" };
}

/** The app shell: picks the screen for the current hash. */
export function App() {
  const [route, setRoute] = useState<Route>(currentRoute);
  const [groups, setGroups] = useState<Group[]>(loadGroups);

  useEffect(() => {
    const onHashChange = () => setRoute(currentRoute());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Remember the group being looked at, so home can offer a way straight back.
  // Only a group that exists: a stale or mistyped link is not worth returning to.
  const openGroupId =
    route.screen === "group" && groups.some((g) => g.id === route.id) ? route.id : null;
  useEffect(() => {
    if (openGroupId !== null) saveLastGroupId(openGroupId);
  }, [openGroupId]);

  function addGroup(group: Group) {
    // Read storage again rather than trusting state, so a group saved from
    // another tab is kept rather than overwritten. Newest first.
    const next = [group, ...loadGroups()];
    saveGroups(next);
    setGroups(next);
    window.location.hash = "#/";
  }

  function addExample() {
    const group = exampleGroup(newId, calendarDate(new Date()));
    const next = [group, ...loadGroups()];
    saveGroups(next);
    setGroups(next);
    window.location.hash = `#/groups/${encodeURIComponent(group.id)}`;
  }

  function updateGroup(updated: Group, options: SaveOptions = {}) {
    const next = loadGroups().map((group) => (group.id === updated.id ? updated : group));
    saveGroups(next);
    setGroups(next);
    if (!options.stayOnSettings) {
      window.location.hash = `#/groups/${encodeURIComponent(updated.id)}`;
    }
  }

  function addExpense(groupId: string, expense: Expense) {
    // Also how Undo puts a deleted expense back, so one already saved (from
    // another tab, say) is not added twice.
    const next = loadGroups().map((group) =>
      group.id === groupId ? restoreExpense(group, expense) : group,
    );
    saveGroups(next);
    setGroups(next);
  }

  function editExpense(groupId: string, expense: Expense) {
    const next = loadGroups().map((group) =>
      group.id === groupId
        ? {
            ...group,
            expenses: group.expenses.map((existing) =>
              existing.id === expense.id ? expense : existing,
            ),
          }
        : group,
    );
    saveGroups(next);
    setGroups(next);
  }

  function deleteExpense(groupId: string, expenseId: string) {
    const next = loadGroups().map((group) =>
      group.id === groupId ? removeExpense(group, expenseId) : group,
    );
    saveGroups(next);
    setGroups(next);
  }

  function recordPayment(groupId: string, settlement: Settlement) {
    const next = loadGroups().map((group) =>
      group.id === groupId
        ? { ...group, settlements: [...(group.settlements ?? []), settlement] }
        : group,
    );
    saveGroups(next);
    setGroups(next);
  }

  function recordPayments(groupId: string, settlements: Settlement[]) {
    const next = loadGroups().map((group) =>
      group.id === groupId
        ? { ...group, settlements: [...(group.settlements ?? []), ...settlements] }
        : group,
    );
    saveGroups(next);
    setGroups(next);
  }

  function deletePayment(groupId: string, settlementId: string) {
    const next = loadGroups().map((group) =>
      group.id === groupId ? removeSettlement(group, settlementId) : group,
    );
    saveGroups(next);
    setGroups(next);
  }

  function deleteGroup(groupId: string) {
    const next = removeGroup(loadGroups(), groupId);
    saveGroups(next);
    setGroups(next);
    // Switch screens in the same render as the removal, so the page never
    // flashes "Group not found" while waiting for the hashchange event.
    setRoute({ screen: "home" });
    window.location.hash = "#/";
  }

  function clearEverything() {
    clearAllData();
    setGroups([]);
  }

  function restoreGroups(restored: Group[]) {
    // A backup replaces everything; it is never merged with what is here.
    saveGroups(restored);
    setGroups(restored);
  }

  if (route.screen === "new") return <NewGroup onCreate={addGroup} />;
  if (route.screen === "settings") {
    const group = groups.find((g) => g.id === route.id);
    return <GroupSettings key={route.id} group={group} onSave={updateGroup} />;
  }
  if (route.screen === "person") {
    const group = groups.find((g) => g.id === route.id);
    return (
      <PersonPage
        key={`${route.id}/${route.personId}`}
        group={group}
        personId={route.personId}
        onRecordPayment={recordPayment}
      />
    );
  }
  if (route.screen === "group") {
    const group = groups.find((g) => g.id === route.id);
    return (
      <GroupPage
        key={route.id}
        group={group}
        onAddExpense={addExpense}
        onEditExpense={editExpense}
        onDeleteExpense={deleteExpense}
        onRecordPayment={recordPayment}
        onRecordPayments={recordPayments}
        onDeletePayment={deletePayment}
        onDeleteGroup={deleteGroup}
      />
    );
  }
  return (
    <Home
      groups={groups}
      onTryExample={addExample}
      onRestore={restoreGroups}
      onClearAll={clearEverything}
    />
  );
}

function NewGroupLink() {
  return (
    <a
      href="#/new"
      className={
        "inline-flex min-h-11 items-center justify-center rounded-btn bg-accent px-5 " +
        "text-ds-base font-semibold text-accent-contrast focus-visible:outline " +
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      }
    >
      New group
    </a>
  );
}

const secondaryButtonClass =
  "inline-flex min-h-11 items-center justify-center rounded-btn border border-default " +
  "px-4 text-ds-sm font-semibold text-ink focus-visible:outline focus-visible:outline-2 " +
  "focus-visible:outline-accent";

const primaryButtonClass =
  "inline-flex min-h-11 items-center justify-center rounded-btn bg-accent px-4 " +
  "text-ds-base font-semibold text-accent-contrast focus-visible:outline " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const dangerButtonClass =
  "inline-flex min-h-11 items-center justify-center rounded-btn border border-neg " +
  "px-4 text-ds-sm font-semibold text-neg focus-visible:outline focus-visible:outline-2 " +
  "focus-visible:outline-accent";

/** "Delete all 2 groups from this phone? This can't be undone." */
function clearAllQuestion(count: number): string {
  const groups = count === 1 ? "the 1 group" : `all ${count} groups`;
  return `Delete ${groups} from this phone? This can't be undone.`;
}

/** Saves every group to a file named for today, in the format the app stores. */
function downloadBackup(groups: Group[]) {
  const url = URL.createObjectURL(
    new Blob([serializeGroups(groups)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `fairshare-backup-${calendarDate(new Date())}.json`;
  link.click();
  // Give the browser a moment to start the download before the URL goes.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type HomeProps = {
  groups: Group[];
  /** Saves the example group and opens it. */
  onTryExample: () => void;
  /** Replaces every group with these. Throws when the browser refuses to store them. */
  onRestore: (groups: Group[]) => void;
  /** Removes every group and the last-group shortcut. Throws when the browser refuses. */
  onClearAll: () => void;
};

/** The home screen: the product's promise, then the groups saved on this device. */
function Home({ groups, onTryExample, onRestore, onClearAll }: HomeProps) {
  // Read once on arrival: home is mounted afresh each time a person returns to it.
  const [lastGroupId] = useState(loadLastGroupId);
  const lastGroup = groups.find((group) => group.id === lastGroupId);
  // The groups in a chosen backup, waiting for the person to confirm.
  const [pendingRestore, setPendingRestore] = useState<Group[] | null>(null);
  const [backupStatus, setBackupStatus] = useState("");
  const [backupError, setBackupError] = useState("");
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [clearError, setClearError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  // The confirmation replaces the restore button, so focus is put back once
  // the next render has brought it back.
  const focusAfterRender = useRef<string | null>(null);

  useEffect(() => {
    if (focusAfterRender.current === null) return;
    document.getElementById(focusAfterRender.current)?.focus();
    focusAfterRender.current = null;
  });

  function chooseBackup() {
    setBackupStatus("");
    setBackupError("");
    fileInput.current?.click();
  }

  async function readBackup(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Cleared so choosing the same file again still counts as a choice.
    input.value = "";
    if (!file) return;
    let restored: Group[] | null;
    try {
      restored = parseGroupsJson(await file.text());
    } catch {
      restored = null;
    }
    if (restored === null) {
      setBackupError("That file isn't a Fairshare backup.");
      return;
    }
    if (restored.length === 0) {
      // Restoring it would only delete every group here.
      setBackupError("That backup has no groups in it, so there is nothing to restore.");
      return;
    }
    setPendingRestore(restored);
    focusAfterRender.current = "confirm-restore-button";
  }

  function confirmRestore() {
    if (!pendingRestore) return;
    try {
      onRestore(pendingRestore);
    } catch {
      setPendingRestore(null);
      setBackupError(
        "Your groups were not restored: this browser refused to store them. Allow this site " +
          "to store data (it is turned off in some private windows), then restore again.",
      );
      focusAfterRender.current = "restore-backup";
      return;
    }
    setBackupStatus(`Restored ${groupCount(pendingRestore.length)}.`);
    setPendingRestore(null);
    focusAfterRender.current = "restore-backup";
  }

  function cancelRestore() {
    setPendingRestore(null);
    focusAfterRender.current = "restore-backup";
  }

  function askToClear() {
    setClearError("");
    setConfirmingClear(true);
    focusAfterRender.current = "cancel-clear-data";
  }

  function cancelClear() {
    setConfirmingClear(false);
    focusAfterRender.current = "clear-data";
  }

  function confirmClear() {
    try {
      onClearAll();
    } catch {
      setConfirmingClear(false);
      setClearError(
        "Nothing was cleared: this browser refused to change what it has stored. Allow this " +
          "site to store data (it is turned off in some private windows), then clear it again.",
      );
      focusAfterRender.current = "clear-data";
      return;
    }
    setConfirmingClear(false);
    // This section goes with the groups, so focus lands on the empty list instead.
    focusAfterRender.current = "groups-heading";
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col gap-8 px-6 py-12">
      <header className="space-y-3">
        <p className="text-ds-xs font-semibold uppercase tracking-[0.2em] text-accent">Fairshare</p>
        <h1 className="font-heading text-3xl text-ink">Split shared costs, settle up fairly</h1>
        <p className="text-ds-base text-muted">
          Record who paid for what on a trip, in a shared flat or after a dinner. Fairshare works
          out who owes whom, in the fewest payments.
        </p>
      </header>

      {lastGroup && (
        <a
          href={`#/groups/${encodeURIComponent(lastGroup.id)}`}
          data-testid="continue-group"
          className={
            "flex min-h-11 items-center justify-between gap-4 rounded-card border border-accent-line " +
            "bg-surface px-card py-3 focus-visible:outline focus-visible:outline-2 " +
            "focus-visible:outline-offset-2 focus-visible:outline-accent"
          }
        >
          <span className="min-w-0 break-words text-ds-base font-semibold text-ink">
            Continue with {lastGroup.name}
          </span>
          <span aria-hidden="true" className="shrink-0 text-ds-sm text-accent">
            Open
          </span>
        </a>
      )}

      {groups.length === 0 ? (
        <section
          aria-labelledby="groups-heading"
          data-testid="groups-empty"
          className="rounded-card border border-default bg-surface p-card"
        >
          <h2
            id="groups-heading"
            tabIndex={-1}
            className="font-heading text-lg text-ink focus:outline-none"
          >
            No groups yet
          </h2>
          <p className="mt-1 text-ds-sm text-muted">
            Start one for a trip, a flat or a dinner, and name the people who share its costs.
          </p>
          <ol
            data-testid="how-it-works"
            aria-label="How it works"
            className="my-4 list-inside list-decimal space-y-1 text-ds-sm text-ink"
          >
            <li>Make a group and name the people</li>
            <li>Add what each person paid</li>
            <li>Settle up in the fewest payments</li>
          </ol>
          <div className="flex flex-wrap gap-3">
            <NewGroupLink />
            <button type="button" onClick={onTryExample} className={secondaryButtonClass}>
              Try an example
            </button>
          </div>
        </section>
      ) : (
        <section aria-labelledby="groups-heading" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-4">
            <h2 id="groups-heading" className="font-heading text-lg text-ink">
              Your groups
            </h2>
            <NewGroupLink />
          </div>
          <ul
            data-testid="groups-list"
            className="divide-y divide-row rounded-card border border-default bg-surface"
          >
            {groups.map((group) => (
              <li key={group.id}>
                <a
                  href={`#/groups/${encodeURIComponent(group.id)}`}
                  className={
                    "flex min-h-11 items-center justify-between gap-4 px-card py-3 " +
                    "focus-visible:outline focus-visible:outline-2 " +
                    "focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                  }
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-baseline gap-x-2">
                      <span className="min-w-0 break-words text-ds-base font-semibold text-ink">
                        {group.name}
                      </span>
                      {isSettled(group) && (
                        <span
                          data-testid="settled-tag"
                          className="rounded-btn border border-default px-2 text-ds-xs font-semibold text-pos"
                        >
                          Settled
                        </span>
                      )}
                    </p>
                    <p className="text-ds-sm text-muted">
                      <span>{peopleCount(group.people.length)}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{group.currency}</span>
                    </p>
                    <p className="text-ds-sm text-muted">
                      {group.expenses.length === 0 ? (
                        "No expenses yet"
                      ) : (
                        <>
                          <span className="font-semibold text-ink">
                            {formatMoney(groupTotalMinor(group), group.currency)}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{expenseCount(group.expenses.length)}</span>
                        </>
                      )}
                    </p>
                  </div>
                  <span aria-hidden="true" className="shrink-0 text-ds-sm text-muted">
                    Open
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="backup-heading" className="flex flex-col gap-3">
        <h2 id="backup-heading" className="font-heading text-lg text-ink">
          Backup
        </h2>
        <p className="text-ds-sm text-muted">
          Groups live only in this browser. Save a backup file to keep them if you clear it or
          change phones.
        </p>
        {/* Kept on the page while empty, so screen readers announce it when it fills. */}
        <p aria-live="polite" className="text-ds-sm text-muted empty:sr-only">
          {backupStatus}
        </p>
        {backupError && (
          <p role="alert" className="rounded-card border border-neg bg-surface p-card text-neg">
            {backupError}
          </p>
        )}
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          data-testid="restore-file"
          onChange={readBackup}
        />
        {pendingRestore ? (
          <div
            role="group"
            aria-labelledby="confirm-restore"
            className="flex flex-col gap-3 rounded-card border border-default bg-surface p-card"
          >
            <p id="confirm-restore" className="text-ds-sm font-semibold text-ink">
              Restore {groupCount(pendingRestore.length)}? This replaces the groups on this phone.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                id="confirm-restore-button"
                onClick={confirmRestore}
                className={primaryButtonClass}
              >
                Restore
              </button>
              <button type="button" onClick={cancelRestore} className={secondaryButtonClass}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {groups.length > 0 && (
              <button
                type="button"
                onClick={() => downloadBackup(groups)}
                className={secondaryButtonClass}
              >
                Back up all groups
              </button>
            )}
            <button
              type="button"
              id="restore-backup"
              onClick={chooseBackup}
              className={secondaryButtonClass}
            >
              Restore from backup
            </button>
          </div>
        )}
      </section>

      {groups.length > 0 && (
        <section
          aria-labelledby="clear-data-heading"
          className="rounded-card border border-default bg-surface p-card"
        >
          <h2 id="clear-data-heading" className="font-heading text-lg text-ink">
            Danger zone
          </h2>
          <p className="mb-4 mt-1 text-ds-sm text-muted">
            Clearing removes every group and its expenses from this phone. Back them up first to
            keep a copy.
          </p>
          {clearError && (
            <p
              role="alert"
              className="mb-4 rounded-card border border-neg bg-surface p-card text-neg"
            >
              {clearError}
            </p>
          )}
          {confirmingClear ? (
            <div role="group" aria-labelledby="confirm-clear-data" className="flex flex-col gap-3">
              <p id="confirm-clear-data" className="text-ds-sm font-semibold text-ink">
                {clearAllQuestion(groups.length)}
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={confirmClear} className={dangerButtonClass}>
                  Delete everything
                </button>
                <button
                  type="button"
                  id="cancel-clear-data"
                  onClick={cancelClear}
                  className={secondaryButtonClass}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              id="clear-data"
              onClick={askToClear}
              className={dangerButtonClass}
            >
              Clear all data
            </button>
          )}
        </section>
      )}
    </main>
  );
}
