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

  await expect(page.getByRole("heading", { level: 1, name: /split shared costs/i })).toBeVisible();
}

test('[AC-1] home row shows total spent and "2 expenses" after adding Dinner and Taxi', async ({
  page,
}) => {
  await createLagosTrip(page);

  await page.getByRole("link", { name: /Lagos trip/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();

  await page.getByLabel("Description").fill("Dinner");
  await page.getByLabel("Amount", { exact: true }).fill("9000");
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toBeVisible();

  await page.getByLabel("Description").fill("Taxi");
  await page.getByLabel("Amount", { exact: true }).fill("3000");
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText("Taxi")).toBeVisible();

  await page.getByRole("link", { name: "All groups" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /split shared costs/i })).toBeVisible();

  const row = page.getByTestId("groups-list").getByRole("link", { name: /Lagos trip/ });
  await expect(row).toContainText("₦12,000.00");
  await expect(row).toContainText("2 expenses");
});

test('[AC-2] a newly created group row on the home screen shows "No expenses yet"', async ({
  page,
}) => {
  await createLagosTrip(page);

  const row = page.getByTestId("groups-list").getByRole("link", { name: /Lagos trip/ });
  await expect(row).toContainText("No expenses yet");
});
