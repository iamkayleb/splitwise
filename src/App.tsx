import { useEffect, useState } from "react";

import { NewGroup } from "./components/NewGroup";
import { peopleCount, type Group } from "./lib/groups";
import { loadGroups, saveGroups } from "./lib/storage";

type Route = "home" | "new";

/**
 * Hash routes (`#/new`), so every screen works under the GitHub Pages
 * sub-path without a server to rewrite URLs. Anything unrecognised is home,
 * which always offers a next step.
 */
function currentRoute(): Route {
  return window.location.hash === "#/new" ? "new" : "home";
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

  function addGroup(group: Group) {
    // Read storage again rather than trusting state, so a group saved from
    // another tab is kept rather than overwritten. Newest first.
    const next = [group, ...loadGroups()];
    saveGroups(next);
    setGroups(next);
    window.location.hash = "#/";
  }

  return route === "new" ? <NewGroup onCreate={addGroup} /> : <Home groups={groups} />;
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
              <li key={group.id} className="px-card py-3">
                <p className="text-ds-base font-semibold text-ink">{group.name}</p>
                <p className="text-ds-sm text-muted">
                  <span>{peopleCount(group.people.length)}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{group.currency}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
