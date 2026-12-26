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

async function expectBayoSettled(page: Page) {
  const balances = page.getByRole("region", { name: "Balances" });
  await expect(balances.getByRole("listitem")).toHaveText([
    "Ada is owed ₦3,000.00",
    "Bayo is settled up",
    "Chi owes ₦3,000.00",
  ]);

  const settle = page.getByRole("region", { name: "Settle up" });
  await expect(settle.getByRole("listitem")).toHaveCount(1);
  await expect(settle.getByTestId("settle-payment")).toHaveText(["Chi pays Ada ₦3,000.00"]);
  await expect(
    settle.getByRole("button", { name: "Record payment: Chi pays Ada", exact: true }),
  ).toBeVisible();
}

async function recordBayosPayment(page: Page) {
  await createAndOpenLagosTrip(page);
  await addDinnerPaidByAdaForAll(page);

  const settle = page.getByRole("region", { name: "Settle up" });
  await expect(settle.getByTestId("settle-payment")).toHaveText([
    "Bayo pays Ada ₦3,000.00",
    "Chi pays Ada ₦3,000.00",
  ]);
  await settle.getByRole("button", { name: "Record payment: Bayo pays Ada", exact: true }).click();
  await expect(settle.getByText("Recorded: Bayo paid Ada ₦3,000.00.")).toBeVisible();
}

test('[AC-1] pressing Record payment on "Bayo pays Ada ₦3,000.00" settles Bayo and leaves only Chi to pay', async ({
  page,
}) => {
  await recordBayosPayment(page);
  await expectBayoSettled(page);

  // A payment is not spending: the expense list still holds only the dinner.
  await expect(page.getByTestId("expenses-list").getByRole("listitem")).toHaveCount(1);
});

test("[AC-2] after recording the payment, reloading shows the same balances and plan", async ({
  page,
}) => {
  await recordBayosPayment(page);
  await expectBayoSettled(page);

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
  await expectBayoSettled(page);
});
