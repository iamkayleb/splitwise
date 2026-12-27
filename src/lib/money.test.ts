import { describe, expect, it } from "vitest";

import { amountProblem, formatMoney, formatMoneyInput, parseMoney } from "./money";

describe("formatMoney", () => {
  it("[AC-4] formats minor units with the currency symbol, thousands and two decimals", () => {
    expect(formatMoney(123450, "NGN")).toBe("₦1,234.50");
    expect(formatMoney(5, "GBP")).toBe("£0.05");
    expect(formatMoney(-5, "NGN")).toBe("-₦0.05");
  });

  it("formats every supported currency", () => {
    expect(formatMoney(100, "USD")).toBe("$1.00");
    expect(formatMoney(99, "EUR")).toBe("€0.99");
    expect(formatMoney(0, "NGN")).toBe("₦0.00");
    expect(formatMoney(123456789, "USD")).toBe("$1,234,567.89");
  });

  it("refuses an amount that is not whole minor units", () => {
    expect(() => formatMoney(1.5, "USD")).toThrow(RangeError);
  });
});

describe("formatMoneyInput", () => {
  it("formats minor units without currency symbol or commas so parseMoney reads it back", () => {
    expect(formatMoneyInput(900000)).toBe("9000.00");
    expect(formatMoneyInput(1250)).toBe("12.50");
    expect(formatMoneyInput(5)).toBe("0.05");
    expect(parseMoney(formatMoneyInput(123456))).toBe(123456);
  });

  it("refuses negative or non-integer minor units", () => {
    expect(() => formatMoneyInput(-1)).toThrow(RangeError);
    expect(() => formatMoneyInput(1.5)).toThrow(RangeError);
  });
});

describe("parseMoney", () => {
  it("[AC-4] reads what a person types as minor units", () => {
    expect(parseMoney("12.5")).toBe(1250);
    expect(parseMoney("1,200")).toBe(120000);
  });

  it.each(["", "abc", "0", "-3", "1.234"])("[AC-4] returns null for %j", (input) => {
    expect(parseMoney(input)).toBeNull();
  });

  it("accepts whole amounts, two decimals and surrounding spaces", () => {
    expect(parseMoney("7")).toBe(700);
    expect(parseMoney("0.05")).toBe(5);
    expect(parseMoney(" 1,234,567.89 ")).toBe(123456789);
  });

  it("does not lose a cent to floating point", () => {
    expect(parseMoney("0.29")).toBe(29);
    expect(parseMoney("1.10")).toBe(110);
  });

  it("rejects malformed grouping, symbols and amounts too large to hold exactly", () => {
    expect(parseMoney("12,00")).toBeNull();
    expect(parseMoney("1,2000")).toBeNull();
    expect(parseMoney("₦5")).toBeNull();
    expect(parseMoney("5.")).toBeNull();
    expect(parseMoney("0.00")).toBeNull();
    expect(parseMoney("99999999999999999")).toBeNull();
  });
});

describe("parseMoney limit", () => {
  it("accepts up to 1,000,000,000 and refuses anything above", () => {
    expect(parseMoney("1000000000")).toBe(100_000_000_000);
    expect(parseMoney("1,000,000,000.00")).toBe(100_000_000_000);
    expect(parseMoney("1000000000.01")).toBeNull();
    expect(parseMoney("1000000001")).toBeNull();
  });
});

describe("amountProblem", () => {
  it.each([
    ["", "Enter an amount."],
    ["0", "Enter an amount greater than zero."],
    ["-3", "Enter an amount greater than zero."],
    ["12.505", "Use at most two decimal places."],
    ["₦500", "Use digits only, such as 9000 or 12.50."],
    ["12 50", "Use digits only, such as 9000 or 12.50."],
    ["1000000001", "That amount is too large."],
  ])("[AC-3] says what is wrong with %j", (input, message) => {
    expect(amountProblem(input)).toBe(message);
  });

  it.each(["9000", "1,200", "12.5"])("[AC-3] returns null for %j", (input) => {
    expect(amountProblem(input)).toBeNull();
  });

  it("checks in order: empty, zero or minus, decimals, digits, limit", () => {
    expect(amountProblem("   ")).toBe("Enter an amount.");
    expect(amountProblem("0.00")).toBe("Enter an amount greater than zero.");
    expect(amountProblem("0,000")).toBe("Enter an amount greater than zero.");
    expect(amountProblem("-12.505")).toBe("Enter an amount greater than zero.");
    expect(amountProblem("−3")).toBe("Enter an amount greater than zero.");
    expect(amountProblem("₦12.505")).toBe("Use at most two decimal places.");
    expect(amountProblem("99999999999.999")).toBe("Use at most two decimal places.");
    expect(amountProblem("abc")).toBe("Use digits only, such as 9000 or 12.50.");
    expect(amountProblem("12,00")).toBe("Use digits only, such as 9000 or 12.50.");
    expect(amountProblem("5.")).toBe("Use digits only, such as 9000 or 12.50.");
    expect(amountProblem(".")).toBe("Use digits only, such as 9000 or 12.50.");
    expect(amountProblem("99999999999999999")).toBe("That amount is too large.");
    expect(amountProblem("1000000000.01")).toBe("That amount is too large.");
  });

  it("finds a problem exactly when parseMoney refuses the input", () => {
    const inputs = [
      ...["", " ", "0", "0.00", "-3", "12.505", "₦500", "12 50", "abc", "12,00", "1,2000"],
      ...["5.", ".5", "0.05", "7", " 1,234,567.89 ", "1000000000", "1000000000.01"],
    ];
    for (const input of inputs) {
      expect(amountProblem(input) === null, JSON.stringify(input)).toBe(parseMoney(input) !== null);
    }
  });
});
