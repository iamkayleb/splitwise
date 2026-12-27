/**
 * Money, stored and shown one way.
 *
 * Amounts are integers in minor units (kobo, cents, pence). Every currency a
 * group can use has two decimal places, so 1 major unit is 100 minor units.
 * Nothing here touches floating-point arithmetic on an amount: parsing works on
 * the digits of the string and formatting on integer division, so `0.1 + 0.2`
 * can never show up as a cent nobody paid.
 */

export const CURRENCIES = ["NGN", "USD", "EUR", "GBP"] as const;

export type Currency = (typeof CURRENCIES)[number];

const SYMBOLS: Record<Currency, string> = {
  NGN: "₦",
  USD: "$",
  EUR: "€",
  GBP: "£",
};

export function currencySymbol(currency: Currency): string {
  return SYMBOLS[currency];
}

export function isCurrency(value: unknown): value is Currency {
  return typeof value === "string" && (CURRENCIES as readonly string[]).includes(value);
}

/** Groups of three digits, separated by commas: `1234567` → `"1,234,567"`. */
function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * `formatMoney(123450, "NGN")` → `"₦1,234.50"`; `formatMoney(-5, "NGN")` → `"-₦0.05"`.
 *
 * The one place an amount becomes text. Every screen calls this, so the same
 * amount never appears two ways.
 */
export function formatMoney(minor: number, currency: Currency): string {
  if (!Number.isSafeInteger(minor)) {
    throw new RangeError(`formatMoney expects an integer amount in minor units, got ${minor}`);
  }
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  const major = Math.floor(abs / 100);
  const cents = abs % 100;
  return `${sign}${SYMBOLS[currency]}${groupThousands(String(major))}.${String(cents).padStart(2, "0")}`;
}

/**
 * Formats a positive integer minor-unit amount as a plain decimal string for
 * editing in an amount input (`900000` → `"9000.00"`), with no symbol or commas.
 */
export function formatMoneyInput(minor: number): string {
  if (!Number.isSafeInteger(minor) || minor < 0) {
    throw new RangeError(
      `formatMoneyInput expects a non-negative integer amount in minor units, got ${minor}`,
    );
  }
  const major = Math.floor(minor / 100);
  const cents = minor % 100;
  return `${major}.${String(cents).padStart(2, "0")}`;
}

/**
 * Plain digits (`1200`) or digits grouped by commas (`1,200`), then optionally a
 * point and one or two decimals. Nothing else: no sign, no symbol, no third
 * decimal, because a person never pays a tenth of a kobo.
 */
const AMOUNT = /^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/;

/** The largest amount one expense or payment can hold: 1,000,000,000 in major units. */
const MAX_MINOR = 1_000_000_000 * 100;

/**
 * The minor units in a string that matches `AMOUNT`. Only exact for amounts up
 * to about 90 trillion; above that it is still larger than `MAX_MINOR`, which is
 * all a caller needs to know.
 */
function minorUnits(match: RegExpExecArray): number {
  const major = (match[1] ?? "").replace(/,/g, "");
  const cents = (match[2] ?? "").padEnd(2, "0");
  return Number(major) * 100 + Number(cents);
}

/**
 * What a person typed, as minor units: `"12.5"` → `1250`, `"1,200"` → `120000`.
 *
 * `null` for anything that is not a positive amount with at most two decimals,
 * including `""`, `"0"` and `"-3"`, and for anything above 1,000,000,000. An
 * expense of nothing, or of less than nothing, is a mistake to point out, not
 * an amount to record. `amountProblem` says which mistake.
 */
export function parseMoney(input: string): number | null {
  const match = AMOUNT.exec(input.trim());
  if (!match) return null;
  const minor = minorUnits(match);
  if (!Number.isSafeInteger(minor) || minor <= 0 || minor > MAX_MINOR) return null;
  return minor;
}

/** Only zeros, with or without commas and a point: `"0"`, `"0.00"`, `"0,000"`. */
const ZERO = /^(?:0[0,]*)?(?:\.0*)?$/;

/**
 * What is wrong with a typed amount, as the message to show under the field, or
 * `null` when `parseMoney` would accept it.
 *
 * The checks run in a fixed order and the first that fails wins: empty, then
 * zero or a minus sign, then a third decimal, then anything that is not digits,
 * commas and one point, then the 1,000,000,000 limit. Both the expense form and
 * the payment form show this message, so the two never disagree.
 */
export function amountProblem(input: string): string | null {
  const text = input.trim();
  if (text === "") return "Enter an amount.";
  if (/^[-\u2212]/.test(text) || (/0/.test(text) && ZERO.test(text))) {
    return "Enter an amount greater than zero.";
  }
  if (/\.\d{3,}$/.test(text)) return "Use at most two decimal places.";
  const match = AMOUNT.exec(text);
  if (!match) return "Use digits only, such as 9000 or 12.50.";
  if (minorUnits(match) > MAX_MINOR) return "That amount is too large.";
  return null;
}
