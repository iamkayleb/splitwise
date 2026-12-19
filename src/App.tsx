/**
 * The home screen.
 *
 * Phase 0 ships only what exists: the product's promise and an honest empty
 * state. Creating a group is the first feature issue; until it lands there is
 * no button for it, because a button that does nothing is worse than none.
 */
export function App() {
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

      <section
        aria-labelledby="groups-heading"
        data-testid="groups-empty"
        className="rounded-card border border-default bg-surface p-card"
      >
        <h2 id="groups-heading" className="font-heading text-lg text-ink">
          No groups yet
        </h2>
        <p className="mt-1 text-ds-sm text-muted">Groups you create will appear here.</p>
      </section>
    </main>
  );
}
