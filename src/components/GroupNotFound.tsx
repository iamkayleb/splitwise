/** Empty-state screen shown when a `#/groups/<id>` route points to an unknown group. */
export function GroupNotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col gap-6 px-6 py-12">
      <header className="space-y-2">
        <p className="text-ds-xs font-semibold uppercase tracking-[0.2em] text-accent">Fairshare</p>
        <h1 className="font-heading text-3xl text-ink">Group not found</h1>
        <p className="text-ds-base text-muted">
          There is no group with that address on this device.
        </p>
      </header>
      <div>
        <a
          href="#/"
          className={
            "inline-flex min-h-11 items-center justify-center rounded-btn bg-accent px-5 " +
            "text-ds-base font-semibold text-accent-contrast focus-visible:outline " +
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          }
        >
          All groups
        </a>
      </div>
    </main>
  );
}
