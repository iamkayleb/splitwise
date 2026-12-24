import { useState, type FormEvent } from "react";

import { renameGroup, type Group } from "../lib/groups";
import { GroupNotFound } from "./GroupNotFound";

const inputClass =
  "block min-h-11 w-full rounded-input border border-row bg-input px-control-x py-control-y " +
  "text-base text-ink focus:border-accent focus:outline-none aria-[invalid=true]:border-neg";

const primaryButtonClass =
  "inline-flex min-h-11 w-full items-center justify-center rounded-btn bg-accent px-4 " +
  "text-ds-base font-semibold text-accent-contrast focus-visible:outline " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const secondaryLinkClass =
  "inline-flex min-h-11 items-center justify-center rounded-btn border border-default " +
  "px-4 text-ds-sm font-semibold text-ink focus-visible:outline focus-visible:outline-2 " +
  "focus-visible:outline-accent";

type Props = {
  group: Group | undefined;
  /** Stores the updated group. Throws when the browser refuses to store it. */
  onSave: (group: Group) => void;
};

/** The `#/groups/<id>/settings` screen: update a group's name. */
export function GroupSettings({ group, onSave }: Props) {
  const [name, setName] = useState(() => group?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  if (!group) return <GroupNotFound />;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!group) return;
    setSaveError(null);

    const result = renameGroup(group, name);
    if (!result.ok) {
      setError(result.error);
      document.getElementById("group-name")?.focus();
      return;
    }

    setError(null);
    try {
      onSave(result.group);
    } catch {
      setSaveError(
        "Your changes were not saved: this browser refused to store them. Allow this site " +
          "to store data (it is turned off in some private windows), then save again.",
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
          <a href={`#/groups/${encodeURIComponent(group.id)}`} className={secondaryLinkClass}>
            Back to group
          </a>
        </div>
        <div>
          <h1 className="font-heading text-3xl text-ink">Group settings</h1>
          <p className="mt-1 text-ds-sm text-muted">{group.name}</p>
        </div>
      </header>

      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <div className="space-y-2">
          <label htmlFor="group-name" className="block text-ds-sm font-semibold text-ink">
            Group name
          </label>
          <input
            id="group-name"
            type="text"
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "group-name-error" : undefined}
            className={inputClass}
          />
          {error && (
            <p id="group-name-error" role="alert" className="text-ds-sm text-neg">
              {error}
            </p>
          )}
        </div>

        {saveError && (
          <p role="alert" className="rounded-card border border-neg bg-surface p-card text-neg">
            {saveError}
          </p>
        )}

        <button type="submit" className={primaryButtonClass}>
          Save
        </button>
      </form>
    </main>
  );
}
