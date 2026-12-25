import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

async function createLagosTripWithDinner(page: Page) {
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

  await page.getByLabel("Description").fill("Dinner");
  await page.getByLabel("Amount", { exact: true }).fill("9000");
  const paidBy = page.getByRole("group", { name: "Paid by" });
  await paidBy.locator("label", { hasText: "Ada" }).click();
  await expect(paidBy.getByRole("radio", { name: "Ada" })).toBeChecked();
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toBeVisible();
}

async function openSettings(page: Page) {
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Group settings" })).toBeVisible();
}

test('[AC-1] a person renames Ada to "Adaeze" in Settings and the group page shows Adaeze as the payer of "Dinner" and in the balances', async ({
  page,
}) => {
  await createLagosTripWithDinner(page);
  await openSettings(page);

  await page.getByRole("button", { name: "Rename Ada" }).click();
  await expect(page.getByLabel("New name for Ada")).toHaveValue("Ada");
  await page.getByLabel("New name for Ada").fill("Adaeze");
  await page
    .getByRole("form", { name: "Rename Ada" })
    .getByRole("button", { name: "Save" })
    .click();

  // Saving a person's name stays on the settings screen.
  await expect(page.getByRole("heading", { level: 1, name: "Group settings" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Rename Adaeze" })).toBeVisible();

  await page.getByRole("link", { name: "Back to group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();

  const dinner = page.getByTestId("expenses-list").getByRole("listitem").filter({
    hasText: "Dinner",
  });
  await expect(dinner).toContainText("Paid by Adaeze");
  await expect(dinner).toContainText("₦9,000.00");

  const balances = page.getByTestId("balances-list");
  await expect(balances.getByRole("listitem").filter({ hasText: "Adaeze" })).toContainText(
    "is owed ₦4,500.00",
  );
  await expect(balances.getByRole("listitem").filter({ hasText: "Bayo" })).toContainText(
    "owes ₦4,500.00",
  );
  await expect(balances.getByText("Ada", { exact: true })).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId("expenses-list")).toContainText("Paid by Adaeze");
});

test('[AC-2] renaming Bayo to "ada" shows the duplicate-name message and keeps the name Bayo', async ({
  page,
}) => {
  await createLagosTripWithDinner(page);
  await openSettings(page);

  await page.getByRole("button", { name: "Rename Bayo" }).click();
  await page.getByLabel("New name for Bayo").fill("ada");
  await page
    .getByRole("form", { name: "Rename Bayo" })
    .getByRole("button", { name: "Save" })
    .click();

  await expect(page.getByRole("alert")).toHaveText(
    '"Ada" is already in this group. Give each person a different name.',
  );
  await expect(page.getByRole("heading", { level: 1, name: "Group settings" })).toBeVisible();

  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Rename Bayo" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: "Rename Bayo" })).toBeVisible();
  await page.getByRole("link", { name: "Back to group" }).click();
  await expect(page.getByTestId("balances-list")).toContainText("Bayo");
  await expect(page.getByTestId("balances-list").getByText("ada", { exact: true })).toHaveCount(0);
});

test('[AC-3] pressing "Cancel" during a rename keeps the old name', async ({ page }) => {
  await createLagosTripWithDinner(page);
  await openSettings(page);

  await page.getByRole("button", { name: "Rename Ada" }).click();
  await page.getByLabel("New name for Ada").fill("Zainab");
  await page.getByRole("button", { name: "Cancel" }).click();

  await expect(page.getByLabel("New name for Ada")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Rename Ada" })).toBeVisible();
  await expect(page.getByTestId("people-list")).not.toContainText("Zainab");

  await page.reload();
  await page.getByRole("link", { name: "Back to group" }).click();
  await expect(page.getByTestId("expenses-list")).toContainText("Paid by Ada");
  await expect(page.getByTestId("expenses-list")).not.toContainText("Zainab");
});
