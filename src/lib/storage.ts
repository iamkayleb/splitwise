import { NOTE_MAX_LENGTH, type Expense, type Group, type Person, type Settlement } from "./groups";
import { isCategory } from "./categories";
import { isCalendarDate } from "./dates";
import type { ExpenseDraft } from "./expenses";
import { isCurrency } from "./money";

export type { Expense, Group, Person, Settlement };

/**
 * The only module that reaches browser storage.
 *
 * Everything is kept under one localStorage key, as
 * `{ "version": 1, "groups": [...] }`. The version is there so a later change
 * to the shape can recognise, and migrate, what an earlier version saved.
 *
 * Loading never throws. Storage that is missing, unreadable, not JSON or from a
 * version this code does not know loads as no groups, because a home screen
 * that crashes on bad data leaves a person with nothing to do about it.
 */

export const STORAGE_KEY = "fairshare";
export const STORAGE_VERSION = 1;

type Stored = { version: typeof STORAGE_VERSION; groups: Group[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPerson(value: unknown): value is Person {
  return isRecord(value) && typeof value.id === "string" && typeof value.name === "string";
}

/**
 * An exact split's parts: one non-negative whole number of minor units for each
 * person in `splitBetween` and nobody else, adding up to the amount. Anything
 * else would make the balances stop summing to zero.
 */
function isShares(value: unknown, splitBetween: string[], amountMinor: number): boolean {
  if (!isRecord(value)) return false;
  const keys = Object.keys(value);
  if (
    keys.length !== splitBetween.length ||
    !splitBetween.every((id) => Object.hasOwn(value, id))
  ) {
    return false;
  }
  let total = 0;
  for (const part of Object.values(value)) {
    if (typeof part !== "number" || !Number.isSafeInteger(part) || part < 0) return false;
    total += part;
  }
  return total === amountMinor;
}

function isExpense(value: unknown): value is Expense {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.description === "string" &&
    typeof value.amountMinor === "number" &&
    Number.isSafeInteger(value.amountMinor) &&
    value.amountMinor > 0 &&
    typeof value.paidBy === "string" &&
    Array.isArray(value.splitBetween) &&
    value.splitBetween.length > 0 &&
    value.splitBetween.every((id) => typeof id === "string") &&
    (value.shares === undefined ||
      isShares(value.shares, value.splitBetween as string[], value.amountMinor)) &&
    (value.date === undefined || isCalendarDate(value.date)) &&
    (value.category === undefined || isCategory(value.category)) &&
    (value.note === undefined ||
      (typeof value.note === "string" && value.note.length <= NOTE_MAX_LENGTH)) &&
    typeof value.createdAt === "string"
  );
}

/**
 * A recorded payment between two different people, of a positive whole number
 * of minor units, on a real day. A payment from someone to themselves, or of
 * nothing, is not one anybody made.
 */
function isSettlement(value: unknown): value is Settlement {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.from === "string" &&
    typeof value.to === "string" &&
    value.from !== value.to &&
    typeof value.amountMinor === "number" &&
    Number.isSafeInteger(value.amountMinor) &&
    value.amountMinor > 0 &&
    isCalendarDate(value.date) &&
    typeof value.createdAt === "string"
  );
}

function parseGroup(value: unknown): Group | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.name !== "string" ||
    !isCurrency(value.currency) ||
    !Array.isArray(value.people) ||
    !value.people.every(isPerson)
  ) {
    return null;
  }
  // Groups saved before expenses, or payments, existed have none.
  if (
    value.expenses !== undefined &&
    (!Array.isArray(value.expenses) || !value.expenses.every(isExpense))
  ) {
    return null;
  }
  if (
    value.settlements !== undefined &&
    (!Array.isArray(value.settlements) || !value.settlements.every(isSettlement))
  ) {
    return null;
  }
  return {
    id: value.id,
    name: value.name,
    currency: value.currency,
    people: value.people,
    expenses: value.expenses ?? [],
    ...(value.settlements !== undefined ? { settlements: value.settlements } : {}),
  };
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Some browsers throw on access when storage is disabled.
    return null;
  }
}

/**
 * The groups list inside a saved `{ "version": 1, "groups": [...] }`, still
 * unchecked, or `null` when the text is not JSON, is from another version, or
 * has no groups list.
 */
function parseStoredGroups(text: string): unknown[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.version !== STORAGE_VERSION) return null;
  if (!Array.isArray(parsed.groups)) return null;
  return parsed.groups;
}

/** The exact text `saveGroups` stores, which is also what a backup file holds. */
export function serializeGroups(groups: Group[]): string {
  const data: Stored = { version: STORAGE_VERSION, groups };
  return JSON.stringify(data);
}

/**
 * Reads a backup. All or nothing: `null` unless the text is the stored format
 * and every group in it is well formed, because restoring part of a backup
 * would silently lose the rest.
 */
export function parseGroupsJson(text: string): Group[] | null {
  const stored = parseStoredGroups(text);
  if (stored === null) return null;
  const groups: Group[] = [];
  for (const value of stored) {
    const group = parseGroup(value);
    if (group === null) return null;
    groups.push(group);
  }
  return groups;
}

export function loadGroups(): Group[] {
  let raw: string | null;
  try {
    raw = storage()?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return [];
  }
  if (raw === null) return [];

  const stored = parseStoredGroups(raw);
  if (stored === null) return [];
  // A group that is not the shape this version writes cannot be shown safely,
  // but the rest still can: unlike a backup, this is all the person has.
  return stored.map(parseGroup).filter((group): group is Group => group !== null);
}

/**
 * Throws when the browser refuses to store (storage disabled or full), so the
 * screen that asked can tell the person their group was not saved.
 */
export function saveGroups(groups: Group[]): void {
  const target = storage();
  if (!target) throw new Error("This browser is not letting Fairshare save anything.");
  target.setItem(STORAGE_KEY, serializeGroups(groups));
}

export const LAST_GROUP_KEY = "fairshare:last-group";

/**
 * The id of the group last opened on this device, or `null` when none has been
 * opened or storage cannot be read. Kept under its own key so it never touches
 * the versioned group data, and a missing or stale id costs nothing.
 */
export function loadLastGroupId(): string | null {
  try {
    return storage()?.getItem(LAST_GROUP_KEY) ?? null;
  } catch {
    return null;
  }
}

/**
 * Remembers the group last opened. A convenience, not data a person entered,
 * so a browser that refuses to store it is ignored rather than reported.
 */
export function saveLastGroupId(id: string): void {
  try {
    storage()?.setItem(LAST_GROUP_KEY, id);
  } catch {
    // Storage disabled or full: the home screen simply offers no shortcut.
  }
}

/**
 * Removes everything Fairshare keeps on this device: the groups and the
 * last-opened group. Other sites' and apps' keys on the same origin are left
 * alone. Throws, like `saveGroups`, when the browser refuses, so the screen can
 * say nothing was cleared.
 *
 * The shortcut goes first: if removing the groups then fails, the person is
 * told and still has every group, having lost only a convenience.
 */
export function clearAllData(): void {
  const target = storage();
  if (!target) throw new Error("This browser is not letting Fairshare change anything.");
  target.removeItem(LAST_GROUP_KEY);
  target.removeItem(STORAGE_KEY);
}

export const DRAFT_KEY_PREFIX = "fairshare:draft:";

const SPLIT_MODES: readonly string[] = ["equal", "exact", "shares", "percent"];

function draftKey(groupId: string): string {
  return DRAFT_KEY_PREFIX + groupId;
}

function sessionStore(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    // Some browsers throw on access when storage is disabled.
    return null;
  }
}

function isTypedRecord(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((part) => typeof part === "string");
}

/**
 * Only the shape is checked, not whether the expense would save: a draft is
 * half-typed by nature, and `createExpense` judges it when the person adds it.
 */
function parseDraft(value: unknown): ExpenseDraft | null {
  if (
    !isRecord(value) ||
    typeof value.description !== "string" ||
    typeof value.amount !== "string" ||
    typeof value.date !== "string" ||
    typeof value.category !== "string" ||
    typeof value.note !== "string" ||
    typeof value.paidBy !== "string" ||
    !Array.isArray(value.splitBetween) ||
    !value.splitBetween.every((id) => typeof id === "string") ||
    typeof value.splitMode !== "string" ||
    !SPLIT_MODES.includes(value.splitMode) ||
    !isTypedRecord(value.exactAmounts) ||
    !isTypedRecord(value.weights)
  ) {
    return null;
  }
  return {
    description: value.description,
    amount: value.amount,
    date: value.date,
    category: value.category,
    note: value.note,
    paidBy: value.paidBy,
    splitBetween: value.splitBetween as string[],
    splitMode: value.splitMode as ExpenseDraft["splitMode"],
    exactAmounts: value.exactAmounts,
    weights: value.weights,
  };
}

/**
 * Keeps the expense a person has started typing in a group, so leaving the
 * group page and coming back does not lose it. Kept in sessionStorage, under a
 * key per group: it lasts as long as the tab, which is as long as a half-typed
 * expense is worth keeping. A convenience, not saved data, so a browser that
 * refuses to store it is ignored rather than reported.
 */
export function saveDraft(groupId: string, draft: ExpenseDraft): void {
  try {
    sessionStore()?.setItem(draftKey(groupId), JSON.stringify(draft));
  } catch {
    // Storage disabled or full: the draft simply is not kept.
  }
}

/**
 * The expense started in this group, or `null` when there is none, storage
 * cannot be read, or what is stored is not a draft.
 */
export function loadDraft(groupId: string): ExpenseDraft | null {
  let raw: string | null;
  try {
    raw = sessionStore()?.getItem(draftKey(groupId)) ?? null;
  } catch {
    return null;
  }
  if (raw === null) return null;
  try {
    return parseDraft(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** Forgets the expense started in this group, once it is added or discarded. */
export function clearDraft(groupId: string): void {
  try {
    sessionStore()?.removeItem(draftKey(groupId));
  } catch {
    // Storage disabled: there was nothing kept to forget.
  }
}
