import type { Currency } from "./money";

/**
 * A group: the people who share costs, and the one currency they share them in.
 *
 * People carry an id as well as a name, so that expenses (a later feature) can
 * point at a person and still be right after the name is corrected.
 */
export type Person = { id: string; name: string };

export type Expense = {
  id: string;
  description: string;
  amountMinor: number;
  paidBy: string;
  splitBetween: string[];
  createdAt: string;
};

export type Group = {
  id: string;
  name: string;
  currency: Currency;
  people: Person[];
  expenses: Expense[];
};

/** What a person filled in on the new-group screen, before it is checked. */
export type GroupDraft = {
  name: string;
  currency: Currency;
  people: string[];
};

/** One message per field that needs fixing, saying what to do about it. */
export type GroupDraftErrors = { name?: string; people?: string };

export type CreateGroupResult =
  { ok: true; group: Group } | { ok: false; errors: GroupDraftErrors };

export const MIN_PEOPLE = 2;

/**
 * Checks a draft and, when it is valid, builds the group.
 *
 * Names are trimmed and blank person fields are ignored, so a spare empty row
 * on the form is not an error. Two people may not share a name, ignoring case
 * and surrounding spaces: "Ada" and " ada " would be impossible to tell apart
 * in a list of who owes whom.
 *
 * `newId` is passed in so this stays a pure function and tests can predict ids.
 */
export function createGroup(draft: GroupDraft, newId: () => string): CreateGroupResult {
  const errors: GroupDraftErrors = {};

  const name = draft.name.trim();
  if (!name) errors.name = "Give the group a name.";

  const people = draft.people.map((p) => p.trim()).filter((p) => p.length > 0);
  const seen = new Map<string, string>();
  for (const person of people) {
    const key = person.toLowerCase();
    const first = seen.get(key);
    if (first !== undefined) {
      errors.people = `"${first}" is named twice. Give each person a different name.`;
      break;
    }
    seen.set(key, person);
  }
  if (people.length < MIN_PEOPLE) {
    errors.people = `Name at least ${MIN_PEOPLE} people. You have named ${people.length}.`;
  }

  if (errors.name || errors.people) return { ok: false, errors };

  return {
    ok: true,
    group: {
      id: newId(),
      name,
      currency: draft.currency,
      people: people.map((p) => ({ id: newId(), name: p })),
      expenses: [],
    },
  };
}

/** `"1 person"`, `"3 people"`. */
export function peopleCount(n: number): string {
  return n === 1 ? "1 person" : `${n} people`;
}

/**
 * Returns a new list without the group with this id, leaving the input list
 * unchanged.
 *
 * An unknown id returns a shallow copy equal to the input list, so deleting a
 * group another tab already removed is harmless rather than an error.
 */
export function removeGroup(groups: Group[], groupId: string): Group[] {
  return groups.filter((group) => group.id !== groupId);
}
