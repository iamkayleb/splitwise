import type { Category } from "./categories";
import { createExpense } from "./expenses";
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
  /**
   * Each person's part, in minor units, when the expense was not split equally.
   * The keys are exactly `splitBetween` and the values add up to `amountMinor`.
   * Absent for an equal split, which is what every expense saved before this
   * field existed was.
   */
  shares?: Record<string, number>;
  /**
   * The day the money was spent, `YYYY-MM-DD`, which may be days before it was
   * entered. Absent on expenses saved before this field existed; those are
   * dated by `createdAt` (see `expenseDate`).
   */
  date?: string;
  /**
   * What it was for. Absent on expenses saved before this field existed; those
   * are shown as "Other" (see `expenseCategory`).
   */
  category?: Category;
  /**
   * Anything worth remembering about it, such as "Includes Bayo's birthday
   * cake": trimmed, at most `NOTE_MAX_LENGTH` characters, and absent rather
   * than empty when there is none. Absent on expenses saved before this field
   * existed.
   */
  note?: string;
  createdAt: string;
};

/**
 * A payment one person made to another to settle up, such as Bayo handing Ada
 * the ₦3,000 the plan said he owed. It is not spending: it moves balance from
 * `to` back to `from` without touching what anyone spent.
 */
export type Settlement = {
  id: string;
  /** Who paid. */
  from: string;
  /** Who was paid. */
  to: string;
  amountMinor: number;
  /** The day it was recorded, `YYYY-MM-DD`. */
  date: string;
  createdAt: string;
};

/** The longest note an expense may carry. */
export const NOTE_MAX_LENGTH = 200;

export type Group = {
  id: string;
  name: string;
  currency: Currency;
  people: Person[];
  expenses: Expense[];
  /** Payments recorded between people. Absent on groups saved before this field existed. */
  settlements?: Settlement[];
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

export type RenameGroupResult = { ok: true; group: Group } | { ok: false; error: string };

export type RenamePersonResult = { ok: true; group: Group } | { ok: false; error: string };

export type AddPersonResult = { ok: true; group: Group } | { ok: false; error: string };

export type RemovePersonResult = { ok: true; group: Group } | { ok: false; error: string };

const BLANK_NAME_ERROR = "Give the group a name.";

const BLANK_PERSON_ERROR = "Give this person a name.";

const MISSING_PERSON_ERROR = "This person is no longer in this group. Go back to the group.";

function duplicatePersonError(existing: Person): string {
  return `"${existing.name}" is already in this group. Give each person a different name.`;
}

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
  if (!name) errors.name = BLANK_NAME_ERROR;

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

/**
 * The group "Try an example" makes, so a newcomer can see a filled-in group
 * without typing one: Ada, Bayo and Chi on a trip, with three expenses spent
 * `today` (`YYYY-MM-DD`). Dinner ₦9,000 paid by Ada for all three, Taxi ₦3,000
 * paid by Bayo for Ada and Bayo, Groceries ₦4,500 paid by Chi for all three.
 *
 * It is built by `createGroup` and `createExpense`, so it passes the checks a
 * typed-in group does and is an ordinary group from then on. The expenses
 * share one `createdAt`, so the list shows them in the order above.
 *
 * `newId` and `now` are passed in so this stays a pure function and tests can
 * predict ids.
 */
export function exampleGroup(
  newId: () => string,
  today: string,
  now: () => string = () => new Date().toISOString(),
): Group {
  const created = createGroup(
    { name: "Example trip", currency: "NGN", people: ["Ada", "Bayo", "Chi"] },
    newId,
  );
  if (!created.ok) throw new Error("The example group failed its own checks.");
  const group = created.group;
  const [ada, bayo, chi] = group.people.map((person) => person.id) as [string, string, string];

  const createdAt = now();
  const examples = [
    {
      description: "Dinner",
      amount: "9000",
      category: "Food and drink",
      paidBy: ada,
      splitBetween: [ada, bayo, chi],
    },
    {
      description: "Taxi",
      amount: "3000",
      category: "Transport",
      paidBy: bayo,
      splitBetween: [ada, bayo],
    },
    {
      description: "Groceries",
      amount: "4500",
      category: "Groceries",
      paidBy: chi,
      splitBetween: [ada, bayo, chi],
    },
  ];
  const expenses = examples.map((example) => {
    const result = createExpense(
      { ...example, date: today, note: "", splitMode: "equal", exactAmounts: {}, weights: {} },
      group,
      newId,
      () => createdAt,
    );
    if (!result.ok)
      throw new Error(`The example expense "${example.description}" failed its own checks.`);
    return result.expense;
  });

  return { ...group, expenses };
}

/**
 * The groups without the one whose id is `groupId`, in the same order. The list
 * passed in is not changed; an unknown id gives back an equal list.
 */
export function removeGroup(groups: Group[], groupId: string): Group[] {
  return groups.filter((group) => group.id !== groupId);
}

/** Returns a copy of `group` with a trimmed non-blank `name`, or an error message. */
export function renameGroup(group: Group, name: string): RenameGroupResult {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, error: BLANK_NAME_ERROR };
  return { ok: true, group: { ...group, name: trimmed } };
}

/**
 * Returns a copy of `group` with the person whose id is `personId` renamed to
 * the trimmed `name`, or an error message.
 *
 * The person keeps their id, so every expense that points at them now shows the
 * new name without being changed. The name may not match anyone else's,
 * ignoring case, for the same reason `createGroup` refuses duplicates; it may
 * match the person's own, so "ada" can be corrected to "Ada".
 */
export function renamePerson(group: Group, personId: string, name: string): RenamePersonResult {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, error: BLANK_PERSON_ERROR };

  if (!group.people.some((person) => person.id === personId)) {
    return { ok: false, error: MISSING_PERSON_ERROR };
  }

  const key = trimmed.toLowerCase();
  const clash = group.people.find(
    (person) => person.id !== personId && person.name.toLowerCase() === key,
  );
  if (clash) return { ok: false, error: duplicatePersonError(clash) };

  return {
    ok: true,
    group: {
      ...group,
      people: group.people.map((person) =>
        person.id === personId ? { ...person, name: trimmed } : person,
      ),
    },
  };
}

/**
 * Returns a copy of `group` with a new person named the trimmed `name` added
 * last, or an error message.
 *
 * The new person gets a fresh id and appears in no existing expense, so they
 * owe nothing for what was spent before they joined. The name may not match
 * anyone's already in the group, ignoring case, as in `renamePerson`.
 *
 * `newId` is passed in so this stays a pure function and tests can predict ids.
 */
export function addPerson(group: Group, name: string, newId: () => string): AddPersonResult {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, error: BLANK_PERSON_ERROR };

  const key = trimmed.toLowerCase();
  const clash = group.people.find((person) => person.name.toLowerCase() === key);
  if (clash) return { ok: false, error: duplicatePersonError(clash) };

  return {
    ok: true,
    group: { ...group, people: [...group.people, { id: newId(), name: trimmed }] },
  };
}

/** Whether `personId` paid for, or shares, any of the group's expenses. */
export function isInAnExpense(group: Group, personId: string): boolean {
  return group.expenses.some(
    (expense) => expense.paidBy === personId || expense.splitBetween.includes(personId),
  );
}

/** The refusal shown for someone who cannot be removed because an expense names them. */
export function inAnExpenseError(person: Person): string {
  return `${person.name} is in an expense, so they can't be removed.`;
}

/** Whether `personId` paid, or was paid, in any of the group's recorded payments. */
export function isInASettlement(group: Group, personId: string): boolean {
  return (group.settlements ?? []).some(
    (settlement) => settlement.from === personId || settlement.to === personId,
  );
}

/** The refusal shown for someone who cannot be removed because a recorded payment names them. */
export function inASettlementError(person: Person): string {
  return `${person.name} has a recorded payment, so they can't be removed.`;
}

/**
 * Returns a copy of `group` without the person whose id is `personId`, or an
 * error message.
 *
 * Only someone in no expense and no recorded payment can be removed: an expense
 * or payment that names a person who is gone could no longer say who paid, and
 * the balances would stop adding up to zero. A group also keeps at least `MIN_PEOPLE` people, as
 * `createGroup` requires.
 */
export function removePerson(group: Group, personId: string): RemovePersonResult {
  const person = group.people.find((p) => p.id === personId);
  if (!person) return { ok: false, error: MISSING_PERSON_ERROR };

  if (isInAnExpense(group, personId)) return { ok: false, error: inAnExpenseError(person) };

  if (isInASettlement(group, personId)) {
    return { ok: false, error: inASettlementError(person) };
  }

  if (group.people.length <= MIN_PEOPLE) {
    return { ok: false, error: `A group needs at least ${MIN_PEOPLE} people.` };
  }

  return {
    ok: true,
    group: { ...group, people: group.people.filter((p) => p.id !== personId) },
  };
}

/** `"1 group"`, `"3 groups"`. */
export function groupCount(n: number): string {
  return n === 1 ? "1 group" : `${n} groups`;
}

/** `"1 person"`, `"3 people"`. */
export function peopleCount(n: number): string {
  return n === 1 ? "1 person" : `${n} people`;
}
