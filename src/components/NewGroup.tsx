import { useEffect, useState, type FormEvent } from "react";

import { createGroup, type Group, type GroupDraftErrors } from "../lib/groups";
import { CURRENCIES, currencySymbol, type Currency } from "../lib/money";

/** Empty rows to start with: enough for a typical group without tapping "Add". */
const STARTING_ROWS = 3;

/**
 * `crypto.randomUUID` exists only in secure contexts, and a phone opening the
 * dev server over the local network is not one.
 */
function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// Inputs use text-base (16px) rather than text-ds-base: below 16px, iOS Safari
// zooms the page when an input takes focus.
const inputClass =
  "block min-h-11 w-full rounded-input border border-row bg-input px-control-x py-control-y " +
  "text-base text-ink focus:border-accent focus:outline-none aria-[invalid=true]:border-neg";

const secondaryClass =
  "inline-flex min-h-11 items-center justify-center rounded-btn border border-default " +
  "px-4 text-ds-base font-semibold text-ink focus-visible:outline focus-visible:outline-2 " +
  "focus-visible:outline-accent";

type Props = {
  /** Stores the group. Throws when the browser refuses to store it. */
  onCreate: (group: Group) => void;
};

/** The `#/new` screen: name a group, pick its currency, name its people. */
export function NewGroup({ onCreate }: Props) {
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<Currency>("NGN");
  const [people, setPeople] = useState<string[]>(() => Array(STARTING_ROWS).fill(""));
  const [errors, setErrors] = useState<GroupDraftErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [focusRow, setFocusRow] = useState<number | null>(null);

  // A row added with "Add another person" takes focus, so the next name can be
  // typed straight away.
  useEffect(() => {
    if (focusRow === null) return;
    document.getElementById(`person-${focusRow}`)?.focus();
    setFocusRow(null);
  }, [focusRow]);

  function setPerson(index: number, value: string) {
    setPeople((rows) => rows.map((row, i) => (i === index ? value : row)));
  }

  function addPerson() {
    setPeople((rows) => [...rows, ""]);
    setFocusRow(people.length);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setSaveError(null);
    const result = createGroup({ name, currency, people }, newId);
    if (!result.ok) {
      setErrors(result.errors);
      document.getElementById(result.errors.name ? "group-name" : "person-0")?.focus();
      return;
    }
    setErrors({});
    try {
      onCreate(result.group);
    } catch {
      setSaveError(
        "Your group was not saved: this browser refused to store it. Allow this site to " +
          "store data (it is turned off in some private windows), then save again.",
      );
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col gap-6 px-6 py-12">
      <header className="space-y-2">
        <p className="text-ds-xs font-semibold uppercase tracking-[0.2em] text-accent">Fairshare</p>
        <h1 className="font-heading text-3xl text-ink">New group</h1>
        <p className="text-ds-base text-muted">
          Name the group and everyone who shares its costs, including you.
        </p>
      </header>

      <form noValidate onSubmit={submit} className="flex flex-col gap-6">
        <div className="space-y-2">
          <label htmlFor="group-name" className="block text-ds-sm font-semibold text-ink">
            Group name
          </label>
          <input
            id="group-name"
            type="text"
            autoComplete="off"
            placeholder="e.g. Lagos trip"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? "group-name-error" : undefined}
            className={inputClass}
          />
          {errors.name && (
            <p id="group-name-error" role="alert" className="text-ds-sm text-neg">
              {errors.name}
            </p>
          )}
        </div>

        <fieldset className="space-y-2">
          <legend className="mb-2 text-ds-sm font-semibold text-ink">Currency</legend>
          <div className="grid grid-cols-4 gap-2">
            {CURRENCIES.map((code) => (
              <label key={code} className="block">
                <input
                  type="radio"
                  name="currency"
                  value={code}
                  checked={currency === code}
                  onChange={() => setCurrency(code)}
                  className="peer sr-only"
                />
                <span
                  className={
                    "flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-btn " +
                    "border border-row bg-input text-ds-base font-semibold text-ink " +
                    "peer-checked:border-accent peer-checked:bg-accent " +
                    "peer-checked:text-accent-contrast peer-focus-visible:outline " +
                    "peer-focus-visible:outline-2 peer-focus-visible:outline-accent"
                  }
                >
                  <span aria-hidden="true">{currencySymbol(code)}</span>
                  {code}
                </span>
              </label>
            ))}
          </div>
          <p className="text-ds-sm text-muted">Every amount in the group uses this currency.</p>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="mb-2 text-ds-sm font-semibold text-ink">People</legend>
          {people.map((person, i) => (
            <input
              key={i}
              id={`person-${i}`}
              type="text"
              autoComplete="off"
              aria-label={`Person ${i + 1}`}
              placeholder={`Person ${i + 1}`}
              value={person}
              onChange={(e) => setPerson(i, e.target.value)}
              aria-invalid={errors.people ? true : undefined}
              aria-describedby={errors.people ? "people-error" : undefined}
              className={inputClass}
            />
          ))}
          {errors.people && (
            <p id="people-error" role="alert" className="text-ds-sm text-neg">
              {errors.people}
            </p>
          )}
          <button type="button" onClick={addPerson} className={`${secondaryClass} w-full`}>
            Add another person
          </button>
        </fieldset>

        {saveError && (
          <p role="alert" className="rounded-card border border-neg bg-surface p-card text-neg">
            {saveError}
          </p>
        )}

        <div className="flex gap-3">
          <a href="#/" className={`${secondaryClass} flex-1`}>
            Cancel
          </a>
          <button
            type="submit"
            className={
              "inline-flex min-h-11 flex-1 items-center justify-center rounded-btn bg-accent px-4 " +
              "text-ds-base font-semibold text-accent-contrast focus-visible:outline " +
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            }
          >
            Save group
          </button>
        </div>
      </form>
    </main>
  );
}
