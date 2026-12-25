import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

async function createFlat(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "New group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New group" })).toBeVisible();

  await page.getByLabel("Group name").fill("Flat");
  await page.getByLabel("Person 1").fill("Ada");
  await page.getByLabel("Person 2").fill("Bayo");
  await page.getByLabel("Person 3").fill("Chi");
  await page.locator("label").filter({ hasText: "NGN" }).click();
  await page.getByRole("button", { name: "Save group" }).click();

  await page.getByRole("link", { name: /Flat/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Flat" })).toBeVisible();
}

/**
 * Fills in an expense for Ada, Bayo and Chi, split "By shares" or "By percent"
 * with the given weight for each, in that order.
 */
async function fillWeightedExpense(
  page: Page,
  {
    description,
    amount,
    payer,
    mode,
    weights,
  }: {
    description: string;
    amount: string;
    payer: string;
    mode: "By shares" | "By percent";
    weights: [string, string, string];
  },
) {
  await page.getByLabel("Description").fill(description);
  await page.getByLabel("Amount", { exact: true }).fill(amount);

  const paidBy = page.getByRole("group", { name: "Paid by" });
  await paidBy.locator("label", { hasText: payer }).click();
  await expect(paidBy.getByRole("radio", { name: payer })).toBeChecked();

  const forWhom = page.getByRole("group", { name: "For whom" });
  for (const name of ["Ada", "Bayo", "Chi"]) {
    await expect(forWhom.getByRole("checkbox", { name })).toBeChecked();
  }

  const howToSplit = page.getByRole("group", { name: "How to split" });
  await howToSplit.locator("label", { hasText: mode }).click();
  await expect(howToSplit.getByRole("radio", { name: mode })).toBeChecked();

  const fields = page.getByRole("group", {
    name: mode === "By shares" ? "Each person's shares" : "Each person's percentage",
  });
  for (const [index, name] of ["Ada", "Bayo", "Chi"].entries()) {
    await fields.getByLabel(name).fill(weights[index]!);
  }
}

async function addRent(page: Page) {
  await fillWeightedExpense(page, {
    description: "Rent",
    amount: "120000",
    payer: "Ada",
    mode: "By shares",
    weights: ["2", "1", "1"],
  });
  await expect(page.getByText("4 shares in total")).toBeVisible();
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText("Rent")).toBeVisible();
}

test('[AC-1] a person splits "Rent" ₦120,000 by shares, Ada 2, Bayo 1, Chi 1, and sees Ada owed ₦60,000.00', async ({
  page,
}) => {
  await createFlat(page);
  await addRent(page);

  const expenses = page.getByTestId("expenses-list");
  await expect(expenses.getByRole("listitem")).toHaveCount(1);
  await expect(expenses.getByText("₦120,000.00")).toBeVisible();

  const balances = page.getByRole("region", { name: "Balances" });
  await expect(balances.getByRole("listitem")).toHaveText([
    "Ada is owed ₦60,000.00",
    "Bayo owes ₦30,000.00",
    "Chi owes ₦30,000.00",
  ]);

  await page.reload();
  await expect(balances.getByRole("listitem")).toHaveText([
    "Ada is owed ₦60,000.00",
    "Bayo owes ₦30,000.00",
    "Chi owes ₦30,000.00",
  ]);
});

test('[AC-2] adding "Fuel" ₦10,000 paid by Bayo by percent, Ada 50, Bayo 25, Chi 25, changes Bayo to owing ₦22,500.00', async ({
  page,
}) => {
  await createFlat(page);
  await addRent(page);

  await fillWeightedExpense(page, {
    description: "Fuel",
    amount: "10000",
    payer: "Bayo",
    mode: "By percent",
    weights: ["50", "25", "25"],
  });
  await expect(page.getByText("Total: 100% of 100%")).toBeVisible();
  await page.getByRole("button", { name: "Add expense" }).click();

  await expect(page.getByTestId("expenses-list").getByRole("listitem")).toHaveCount(2);
  const balances = page.getByRole("region", { name: "Balances" });
  await expect(balances.getByRole("listitem")).toHaveText([
    "Ada is owed ₦55,000.00",
    "Bayo owes ₦22,500.00",
    "Chi owes ₦32,500.00",
  ]);
});

test('[AC-3] percentages of 50, 25 and 15 are refused with "The percentages add up to 90%, not 100%." and nothing is added', async ({
  page,
}) => {
  await createFlat(page);
  await fillWeightedExpense(page, {
    description: "Fuel",
    amount: "10000",
    payer: "Bayo",
    mode: "By percent",
    weights: ["50", "25", "15"],
  });
  await expect(page.getByText("Total: 90% of 100%")).toBeVisible();

  await page.getByRole("button", { name: "Add expense" }).click();

  await expect(page.getByRole("alert")).toHaveText("The percentages add up to 90%, not 100%.");
  await expect(page.getByTestId("expenses-empty")).toBeVisible();
  await expect(page.getByTestId("balances-empty")).toBeVisible();
  await expect(page.getByLabel("Description")).toHaveValue("Fuel");

  await page.reload();
  await expect(page.getByTestId("expenses-empty")).toBeVisible();
});
