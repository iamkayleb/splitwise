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

test('[AC-1] a person edits "Dinner" from 9000 to 12000 and sees it updated with Ada owed ₦8,000.00', async ({
  page,
}) => {
  await createLagosTripWithDinner(page);

  await page.getByRole("button", { name: "Edit Dinner" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Edit expense" })).toBeVisible();
  await expect(page.getByLabel("Description")).toHaveValue("Dinner");
  await expect(page.getByLabel("Amount", { exact: true })).toHaveValue("9000.00");
  await expect(
    page.getByRole("group", { name: "Paid by" }).getByRole("radio", { name: "Ada" }),
  ).toBeChecked();
  const forWhom = page.getByRole("group", { name: "For whom" });
  for (const name of ["Ada", "Bayo", "Chi"]) {
    await expect(forWhom.getByRole("checkbox", { name })).toBeChecked();
  }
  await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();

  await page.getByLabel("Amount", { exact: true }).fill("12000");
  await page.getByRole("button", { name: "Save changes" }).click();

  const expenses = page.getByTestId("expenses-list");
  await expect(expenses.getByRole("listitem")).toHaveCount(1);
  await expect(expenses.getByText("Dinner")).toBeVisible();
  await expect(expenses.getByText("₦12,000.00")).toBeVisible();

  const balances = page.getByRole("region", { name: "Balances" });
  await expect(balances.getByRole("listitem")).toHaveText([
    "Ada is owed ₦8,000.00",
    "Bayo owes ₦4,000.00",
    "Chi owes ₦4,000.00",
  ]);

  await expect(page.getByRole("heading", { level: 2, name: "Add expense" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add expense" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel" })).toHaveCount(0);
});

test('[AC-2] after editing "Dinner" to 12000, reloading still shows "₦12,000.00" and one expense', async ({
  page,
}) => {
  await createLagosTripWithDinner(page);

  await page.getByRole("button", { name: "Edit Dinner" }).click();
  await page.getByLabel("Amount", { exact: true }).fill("12000");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByTestId("expenses-list").getByText("₦12,000.00")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();

  const expenses = page.getByTestId("expenses-list");
  await expect(expenses.getByRole("listitem")).toHaveCount(1);
  await expect(expenses.getByText("Dinner")).toBeVisible();
  await expect(expenses.getByText("₦12,000.00")).toBeVisible();
});

test('[AC-3] clearing description while editing is refused, and Cancel leaves "Dinner" at "₦9,000.00" in Add expense mode', async ({
  page,
}) => {
  await createLagosTripWithDinner(page);

  await page.getByRole("button", { name: "Edit Dinner" }).click();
  await page.getByLabel("Description").fill("");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByRole("alert")).toHaveText("Say what the expense was for.");
  await expect(page.getByRole("heading", { level: 2, name: "Edit expense" })).toBeVisible();

  await page.getByRole("button", { name: "Cancel" }).click();

  const expenses = page.getByTestId("expenses-list");
  await expect(expenses.getByText("Dinner")).toBeVisible();
  await expect(expenses.getByText("₦9,000.00")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Add expense" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add expense" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel" })).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByLabel("Description")).toHaveValue("");
});
