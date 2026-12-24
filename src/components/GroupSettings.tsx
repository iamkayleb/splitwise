import { useEffect, useRef, useState, type FormEvent } from "react";

import { addPerson, renameGroup, renamePerson, type Group, type Person } from "../lib/groups";
import { newId } from "../lib/id";
import { GroupNotFound } from "./GroupNotFound";

const inputClass =
  "block min-h-11 w-full rounded-input border border-row bg-input px-control-x py-control-y " +
  "text-base text-ink focus:border-accent focus:outline-none aria-[invalid=true]:border-neg";

const primaryButtonClass =
  "inline-flex min-h-11 w-full items-center justify-center rounded-btn bg-accent px-4 " +
  "text-ds-base font-semibold text-accent-contrast focus-visible:outline " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const smallPrimaryButtonClass =
  "inline-flex min-h-11 items-center justify-center rounded-btn bg-accent px-4 " +
  "text-ds-sm font-semibold text-accent-contrast focus-visible:outline " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const secondaryLinkClass =
  "inline-flex min-h-11 items-center justify-center rounded-btn border border-default " +
  "px-4 text-ds-sm font-semibold text-ink focus-visible:outline focus-visible:outline-2 " +
  "focus-visible:outline-accent";

const SAVE_REFUSED_ERROR =
  "Your changes were not saved: this browser refused to store them. Allow this site " +
  "to store data (it is turned off in some private windows), then save again.";

export type SaveOptions = {
  /** Stay on this screen after saving, rather than going back to the group. */
  stayOnSettings?: boolean;
};

type Props = {
  group: Group | undefined;
  /** Stores the updated group. Throws when the browser refuses to store it. */
  onSave: (group: Group, options?: SaveOptions) => void;
};

/**
 * The `#/groups/<id>/settings` screen: update a group's name and its people's
 * names, and add someone who joined later.
 */
export function GroupSettings({ group, onSave }: Props) {
  const [name, setName] = useState(() => group?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  // The person whose row is a text field, what is typed in it, and what went wrong.
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [personName, setPersonName] = useState("");
  const [personError, setPersonError] = useState<string | null>(null);
  const [personSaveError, setPersonSaveError] = useState<string | null>(null);
  // The "Add a person" field, and what went wrong with it.
  const [newPersonName, setNewPersonName] = useState("");
  const [newPersonError, setNewPersonError] = useState<string | null>(null);
  const [newPersonSaveError, setNewPersonSaveError] = useState<string | null>(null);
  // Where focus goes once the next render has put that element on the page,
  // because a person's row swaps between its name and a text field.
  const focusAfterRender = useRef<string | null>(null);

  useEffect(() => {
    if (focusAfterRender.current === null) return;
    document.getElementById(focusAfterRender.current)?.focus();
    focusAfterRender.current = null;
  });

  if (!group) return <GroupNotFound />;

  function startRename(person: Person) {
    setRenamingId(person.id);
    setPersonName(person.name);
    setPersonError(null);
    setPersonSaveError(null);
    focusAfterRender.current = `person-name-${person.id}`;
  }

  function stopRename(personId: string) {
    setRenamingId(null);
    setPersonError(null);
    setPersonSaveError(null);
    focusAfterRender.current = `rename-person-${personId}`;
  }

  function submitPerson(event: FormEvent, personId: string) {
    event.preventDefault();
    if (!group) return;
    setPersonSaveError(null);

    const result = renamePerson(group, personId, personName);
    if (!result.ok) {
      setPersonError(result.error);
      document.getElementById(`person-name-${personId}`)?.focus();
      return;
    }

    setPersonError(null);
    try {
      onSave(result.group, { stayOnSettings: true });
    } catch {
      setPersonSaveError(SAVE_REFUSED_ERROR);
      return;
    }
    stopRename(personId);
  }

  function submitNewPerson(event: FormEvent) {
    event.preventDefault();
    if (!group) return;
    setNewPersonSaveError(null);
    // Keep focus in the field either way, so the next name can be typed at once.
    const input = document.getElementById("new-person-name");

    const result = addPerson(group, newPersonName, newId);
    if (!result.ok) {
      setNewPersonError(result.error);
      input?.focus();
      return;
    }

    setNewPersonError(null);
    try {
      onSave(result.group, { stayOnSettings: true });
    } catch {
      setNewPersonSaveError(SAVE_REFUSED_ERROR);
      input?.focus();
      return;
    }
    setNewPersonName("");
    input?.focus();
  }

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
      setSaveError(SAVE_REFUSED_ERROR);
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

      <section aria-labelledby="people-heading" className="flex flex-col gap-3">
        <div>
          <h2 id="people-heading" className="font-heading text-lg text-ink">
            People
          </h2>
          <p className="mt-1 text-ds-sm text-muted">
            Correct a misspelt name. Their expenses and balance stay with them.
          </p>
        </div>
        <ul
          data-testid="people-list"
          className="divide-y divide-row rounded-card border border-default bg-surface"
        >
          {group.people.map((person) =>
            renamingId === person.id ? (
              <li key={person.id} className="px-card py-3">
                <form
                  noValidate
                  aria-label={`Rename ${person.name}`}
                  onSubmit={(e) => submitPerson(e, person.id)}
                  className="flex flex-col gap-3"
                >
                  <div className="space-y-2">
                    <label
                      htmlFor={`person-name-${person.id}`}
                      className="block text-ds-sm font-semibold text-ink"
                    >
                      New name for {person.name}
                    </label>
                    <input
                      id={`person-name-${person.id}`}
                      type="text"
                      autoComplete="off"
                      value={personName}
                      onChange={(e) => setPersonName(e.target.value)}
                      aria-invalid={personError ? true : undefined}
                      aria-describedby={personError ? `person-name-${person.id}-error` : undefined}
                      className={inputClass}
                    />
                    {personError && (
                      <p
                        id={`person-name-${person.id}-error`}
                        role="alert"
                        className="text-ds-sm text-neg"
                      >
                        {personError}
                      </p>
                    )}
                    {personSaveError && (
                      <p role="alert" className="text-ds-sm text-neg">
                        {personSaveError}
                      </p>
                    )}
                  </div>
                  <div className="flex justify-end gap-2">
                    <button type="submit" className={smallPrimaryButtonClass}>
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => stopRename(person.id)}
                      className={secondaryLinkClass}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </li>
            ) : (
              <li key={person.id} className="flex items-center justify-between gap-4 px-card py-3">
                <p className="min-w-0 break-words text-ds-base text-ink">{person.name}</p>
                <button
                  type="button"
                  id={`rename-person-${person.id}`}
                  aria-label={`Rename ${person.name}`}
                  onClick={() => startRename(person)}
                  className={secondaryLinkClass}
                >
                  Rename
                </button>
              </li>
            ),
          )}
        </ul>
        <form
          noValidate
          aria-label="New person"
          onSubmit={submitNewPerson}
          className="flex flex-col gap-2"
        >
          <label htmlFor="new-person-name" className="block text-ds-sm font-semibold text-ink">
            Add a person
          </label>
          <p id="new-person-help" className="text-ds-sm text-muted">
            Someone who joins later owes nothing for expenses added before they joined.
          </p>
          <div className="flex gap-2">
            <input
              id="new-person-name"
              type="text"
              autoComplete="off"
              value={newPersonName}
              onChange={(e) => setNewPersonName(e.target.value)}
              aria-invalid={newPersonError ? true : undefined}
              aria-describedby={
                newPersonError ? "new-person-help new-person-name-error" : "new-person-help"
              }
              className={`${inputClass} min-w-0 flex-1`}
            />
            <button type="submit" className={`${smallPrimaryButtonClass} shrink-0`}>
              Add person
            </button>
          </div>
          {newPersonError && (
            <p id="new-person-name-error" role="alert" className="text-ds-sm text-neg">
              {newPersonError}
            </p>
          )}
          {newPersonSaveError && (
            <p role="alert" className="text-ds-sm text-neg">
              {newPersonSaveError}
            </p>
          )}
        </form>
      </section>
    </main>
  );
}
