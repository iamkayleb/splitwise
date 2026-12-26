import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

async function createAndOpenLagosTrip(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "New group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New group" })).toBeVisible();

  await page.getByLabel("Group name").fill("Lagos trip");
  await page.getByLabel("Person 1").fill("Ada");
  await page.getByLabel("Person 2").fill("Bayo");
  await page.getByLabel("Person 3").fill("Chi");
  await page.locator("label").filter({ hasText: "NGN" }).click();
  await page.getByRole("button", { name: "Save group" }).click();

  await page.getByRole("link", { name: /Lagos trip/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
}

async function addDinnerPaidByAdaForAll(page: Page) {
  await page.getByLabel("Description").fill("Dinner");
  await page.getByLabel("Amount", { exact: true }).fill("9000");

  const paidBy = page.getByRole("group", { name: "Paid by" });
  await paidBy.locator("label", { hasText: "Ada" }).click();
  await expect(paidBy.getByRole("radio", { name: "Ada" })).toBeChecked();

  const forWhom = page.getByRole("group", { name: "For whom" });
  for (const name of ["Ada", "Bayo", "Chi"]) {
    await expect(forWhom.getByRole("checkbox", { name })).toBeChecked();
  }

  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toBeVisible();
}

async function recordWithForm(page: Page, from: string, to: string, amount: string) {
  const form = page.getByRole("form", { name: "Record a payment" });
  await form.getByLabel("From").selectOption({ label: from });
  await form.getByLabel("To").selectOption({ label: to });
  await form.getByLabel("Payment Amount").fill(amount);
  await form.getByRole("button", { name: "Record a payment" }).click();
}

async function expectBalances(page: Page, balances: string[]) {
  await expect(page.getByRole("region", { name: "Balances" }).getByRole("listitem")).toHaveText(
    balances,
  );
}

async function recordChisThousand(page: Page) {
  await createAndOpenLagosTrip(page);
  await addDinnerPaidByAdaForAll(page);
  await expectBalances(page, [
    "Ada is owed ₦6,000.00",
    "Bayo owes ₦3,000.00",
    "Chi owes ₦3,000.00",
  ]);

  await recordWithForm(page, "Chi", "Ada", "1000");
}

test('[AC-1] recording ₦1,000 from Chi to Ada with the form leaves Chi owing ₦2,000.00 and lists "Chi paid Ada ₦1,000.00" under Payments', async ({
  page,
}) => {
  await recordChisThousand(page);

  await expectBalances(page, [
    "Ada is owed ₦5,000.00",
    "Bayo owes ₦3,000.00",
    "Chi owes ₦2,000.00",
  ]);
  const payments = page.getByRole("region", { name: "Payments" });
  await expect(payments.getByTestId("payment")).toHaveText(["Chi paid Ada ₦1,000.00"]);
  // A payment is not spending: the expense list still holds only the dinner.
  await expect(page.getByTestId("expenses-list").getByRole("listitem")).toHaveCount(1);
});

test("[AC-2] deleting the payment removes it from the list and restores the balances it changed", async ({
  page,
}) => {
  await recordChisThousand(page);
  const payments = page.getByRole("region", { name: "Payments" });
  await expect(payments.getByTestId("payment")).toHaveText(["Chi paid Ada ₦1,000.00"]);

  await payments.getByRole("button", { name: "Delete payment: Chi paid Ada", exact: true }).click();

  await expect(payments.getByTestId("payment")).toHaveCount(0);
  await expect(payments.getByText("No payments recorded yet.")).toBeVisible();
  await expectBalances(page, [
    "Ada is owed ₦6,000.00",
    "Bayo owes ₦3,000.00",
    "Chi owes ₦3,000.00",
  ]);

  // Stored, not only shown: a reload agrees.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
  await expect(payments.getByText("No payments recorded yet.")).toBeVisible();
  await expectBalances(page, [
    "Ada is owed ₦6,000.00",
    "Bayo owes ₦3,000.00",
    "Chi owes ₦3,000.00",
  ]);
});

test('[AC-3] a new group shows "No payments recorded yet." and Chi paying Chi is refused with "Choose two different people."', async ({
  page,
}) => {
  await createAndOpenLagosTrip(page);
  const payments = page.getByRole("region", { name: "Payments" });
  await expect(payments.getByText("No payments recorded yet.")).toBeVisible();

  await recordWithForm(page, "Chi", "Chi", "1000");

  await expect(payments.getByRole("alert")).toHaveText("Choose two different people.");
  await expect(payments.getByTestId("payment")).toHaveCount(0);
  await expect(payments.getByText("No payments recorded yet.")).toBeVisible();

  // Nothing was stored either.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
  await expect(payments.getByText("No payments recorded yet.")).toBeVisible();
  await expect(page.getByTestId("balances-empty")).toBeVisible();
});
