import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

async function createLagosTrip(page: Page) {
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

function row(page: Page, description: string) {
  return page.getByTestId("expenses-list").getByRole("listitem").filter({ hasText: description });
}

test('[AC-1] "Taxi" ₦3,000 added as Transport shows Transport on its row and when edited', async ({
  page,
}) => {
  await createLagosTrip(page);

  await page.getByLabel("Description").fill("Taxi");
  await page.getByLabel("Amount", { exact: true }).fill("3000");
  await page.getByLabel("Category", { exact: true }).selectOption("Transport");
  await page.getByRole("button", { name: "Add expense" }).click();

  await expect(row(page, "Taxi")).toContainText("Transport");
  await expect(row(page, "Taxi")).toContainText("₦3,000.00");
  await expect(page.getByLabel("Category", { exact: true })).toHaveValue("Other");

  await page.reload();
  await expect(row(page, "Taxi")).toContainText("Transport");

  await page.getByRole("button", { name: "Edit Taxi" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Edit expense" })).toBeVisible();
  await expect(page.getByLabel("Category", { exact: true })).toHaveValue("Transport");
});

test('[AC-2] an expense added without choosing a category shows "Other"', async ({ page }) => {
  await createLagosTrip(page);

  await expect(page.getByLabel("Category", { exact: true })).toHaveValue("Other");
  await page.getByLabel("Description").fill("Dinner");
  await page.getByLabel("Amount", { exact: true }).fill("9000");
  await page.getByRole("button", { name: "Add expense" }).click();

  await expect(row(page, "Dinner")).toContainText("Other");
  await expect(row(page, "Dinner")).not.toContainText("Transport");
});
