import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

async function createAndOpenAdaAndBayo(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "New group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New group" })).toBeVisible();

  await page.getByLabel("Group name").fill("Lagos trip");
  await page.getByLabel("Person 1").fill("Ada");
  await page.getByLabel("Person 2").fill("Bayo");
  await page.locator("label").filter({ hasText: "NGN" }).click();
  await page.getByRole("button", { name: "Save group" }).click();

  await page.getByRole("link", { name: /Lagos trip/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
}

/** What the browser has stored for the one group, so "records nothing" is checked at the source. */
const storedGroup = (page: Page) =>
  page.evaluate(() => {
    const raw = localStorage.getItem("fairshare");
    if (!raw) return { expenses: [], settlements: [] };
    const parsed = JSON.parse(raw) as {
      groups?: Array<{ expenses?: unknown[]; settlements?: unknown[] }>;
    };
    const group = parsed.groups?.[0];
    return { expenses: group?.expenses ?? [], settlements: group?.settlements ?? [] };
  });

test('[AC-1] an expense of "12.505" asks for two decimals, "₦500" asks for digits, and "12.50" is added', async ({
  page,
}) => {
  await createAndOpenAdaAndBayo(page);
  const amount = page.getByLabel("Amount", { exact: true });
  const add = page.getByRole("button", { name: "Add expense" });

  await page.getByLabel("Description").fill("Dinner");
  await amount.fill("12.505");
  await add.click();
  // The message sits under the amount field and is the field's description.
  await expect(page.getByRole("alert")).toHaveText("Use at most two decimal places.");
  await expect(amount).toHaveAccessibleDescription("Use at most two decimal places.");
  await expect(page.getByTestId("expenses-empty")).toBeVisible();
  expect((await storedGroup(page)).expenses).toEqual([]);

  await amount.fill("₦500");
  await add.click();
  await expect(page.getByRole("alert")).toHaveText("Use digits only, such as 9000 or 12.50.");
  await expect(amount).toHaveAccessibleDescription("Use digits only, such as 9000 or 12.50.");
  await expect(page.getByTestId("expenses-empty")).toBeVisible();
  expect((await storedGroup(page)).expenses).toEqual([]);

  await amount.fill("12.50");
  await add.click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toBeVisible();
  await expect(page.getByTestId("expenses-list").getByText("₦12.50")).toBeVisible();
  expect((await storedGroup(page)).expenses).toHaveLength(1);
});

test('[AC-2] recording a payment from Bayo to Ada with no amount, then "0", says what to enter and records nothing', async ({
  page,
}) => {
  await createAndOpenAdaAndBayo(page);
  const form = page.getByRole("form", { name: "Record a payment" });
  await form.getByLabel("From").selectOption({ label: "Bayo" });
  await form.getByLabel("To").selectOption({ label: "Ada" });
  const amount = form.getByLabel("Payment Amount");
  const record = form.getByRole("button", { name: "Record a payment" });

  await amount.fill("");
  await record.click();
  await expect(form.getByRole("alert")).toHaveText("Enter an amount.");
  await expect(amount).toHaveAccessibleDescription("Enter an amount.");

  await amount.fill("0");
  await record.click();
  await expect(form.getByRole("alert")).toHaveText("Enter an amount greater than zero.");
  await expect(amount).toHaveAccessibleDescription("Enter an amount greater than zero.");

  const payments = page.getByRole("region", { name: "Payments" });
  await expect(payments.getByTestId("payment")).toHaveCount(0);
  await expect(payments.getByText("No payments recorded yet.")).toBeVisible();
  expect((await storedGroup(page)).settlements).toEqual([]);
});
