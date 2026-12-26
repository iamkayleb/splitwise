import { useEffect, useState } from "react";

import { GroupPage } from "./components/GroupPage";
import { GroupSettings, type SaveOptions } from "./components/GroupSettings";
import { NewGroup } from "./components/NewGroup";
import { PersonPage } from "./components/PersonPage";
import { isSettled } from "./lib/balances";
import { removeExpense } from "./lib/expenses";
import { peopleCount, removeGroup, type Expense, type Group, type Settlement } from "./lib/groups";
import { formatMoney } from "./lib/money";
import { removeSettlement } from "./lib/settlements";
import { loadGroups, loadLastGroupId, saveGroups, saveLastGroupId } from "./lib/storage";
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

  function updateGroup(updated: Group, options: SaveOptions = {}) {
    const next = loadGroups().map((group) => (group.id === updated.id ? updated : group));
    saveGroups(next);
    setGroups(next);
    if (!options.stayOnSettings) {
      window.location.hash = `#/groups/${encodeURIComponent(updated.id)}`;
    }
  }

  function addExpense(groupId: string, expense: Expense) {
    const next = loadGroups().map((group) =>
      group.id === groupId ? { ...group, expenses: [expense, ...group.expenses] } : group,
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
  return <Home groups={groups} />;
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

/** The home screen: the product's promise, then the groups saved on this device. */
function Home({ groups }: { groups: Group[] }) {
  // Read once on arrival: home is mounted afresh each time a person returns to it.
  const [lastGroupId] = useState(loadLastGroupId);
  const lastGroup = groups.find((group) => group.id === lastGroupId);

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
          <h2 id="groups-heading" className="font-heading text-lg text-ink">
            No groups yet
          </h2>
          <p className="mb-4 mt-1 text-ds-sm text-muted">
            Start one for a trip, a flat or a dinner, and name the people who share its costs.
          </p>
          <NewGroupLink />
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
    </main>
  );
}
