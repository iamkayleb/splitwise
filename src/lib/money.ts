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

/**
 * What a person typed, as minor units: `"12.5"` → `1250`, `"1,200"` → `120000`.
 *
 * `null` for anything that is not a positive amount with at most two decimals,
 * including `""`, `"0"` and `"-3"`. An expense of nothing, or of less than
 * nothing, is a mistake to point out, not an amount to record.
 */
export function parseMoney(input: string): number | null {
  const match = AMOUNT.exec(input.trim());
  if (!match) return null;
  const major = (match[1] ?? "").replace(/,/g, "");
  const cents = (match[2] ?? "").padEnd(2, "0");
  const minor = Number(major) * 100 + Number(cents);
  if (!Number.isSafeInteger(minor) || minor <= 0) return null;
  return minor;
}
