import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

async function createLagosTripWithDinner(page: Page) {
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

async function openPerson(page: Page, name: string) {
  await page
    .getByRole("region", { name: "Balances" })
    .getByRole("link", { name, exact: true })
    .click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

async function recordBayosPaymentFromBayosScreen(page: Page) {
  await createLagosTripWithDinner(page);
  await openPerson(page, "Bayo");

  const settle = page.getByRole("region", { name: "Settle up" });
  await expect(settle.getByTestId("person-settle-payment")).toHaveText(["Bayo pays Ada ₦3,000.00"]);
  await settle.getByRole("button", { name: "Record payment: Bayo pays Ada", exact: true }).click();
}

test('[AC-1] Ada\'s screen lists "Bayo pays Ada ₦3,000.00" and "Chi pays Ada ₦3,000.00" under Settle up', async ({
  page,
}) => {
  await createLagosTripWithDinner(page);
  await openPerson(page, "Ada");

  const settle = page.getByRole("region", { name: "Settle up" });
  await expect(settle.getByTestId("person-settle-payment")).toHaveText([
    "Bayo pays Ada ₦3,000.00",
    "Chi pays Ada ₦3,000.00",
  ]);
  await expect(settle.getByRole("button", { name: /^Record payment/ })).toHaveCount(2);
});

test('[AC-2] Bayo\'s screen lists only "Bayo pays Ada ₦3,000.00"; recording it shows "Bayo has nothing to settle." and "Bayo is settled up"', async ({
  page,
}) => {
  await recordBayosPaymentFromBayosScreen(page);

  const settle = page.getByRole("region", { name: "Settle up" });
  await expect(settle.getByText("Recorded: Bayo paid Ada ₦3,000.00.")).toBeVisible();
  await expect(settle.getByText("Bayo has nothing to settle.")).toBeVisible();
  await expect(settle.getByTestId("person-settle-payment")).toHaveCount(0);
  await expect(page.getByTestId("person-balance")).toHaveText("Bayo is settled up");
  // Focus is not lost with the button that had it.
  await expect(settle.getByRole("heading", { name: "Settle up" })).toBeFocused();
});

test('[AC-3] back on the group page after recording Bayo\'s payment, the plan shows only "Chi pays Ada ₦3,000.00"', async ({
  page,
}) => {
  await recordBayosPaymentFromBayosScreen(page);
  await expect(page.getByText("Bayo has nothing to settle.")).toBeVisible();

  await page.getByRole("link", { name: "Back to Lagos trip" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();

  const settle = page.getByRole("region", { name: "Settle up" });
  await expect(settle.getByTestId("settle-payment")).toHaveText(["Chi pays Ada ₦3,000.00"]);
});
