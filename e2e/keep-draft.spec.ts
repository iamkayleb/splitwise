import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

const KEPT_NOTE = "We kept the expense you started.";

async function createLagosTrip(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "New group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New group" })).toBeVisible();

  await page.getByLabel("Group name").fill("Lagos trip");
  await page.getByLabel("Person 1").fill("Ada");
  await page.getByLabel("Person 2").fill("Bayo");
  await page.getByRole("button", { name: "Save group" }).click();

  await expect(page.getByRole("heading", { level: 1, name: /split shared costs/i })).toBeVisible();
}

async function openLagosTrip(page: Page) {
  await page
    .getByTestId("groups-list")
    .getByRole("link", { name: /Lagos trip/ })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
}

async function goHome(page: Page) {
  await page.getByRole("link", { name: "All groups" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /split shared costs/i })).toBeVisible();
}

async function startDinnerAndComeBack(page: Page) {
  await createLagosTrip(page);
  await openLagosTrip(page);
  await page.getByLabel("Description").fill("Dinner");
  await page.getByLabel("Amount", { exact: true }).fill("9000");

  await goHome(page);
  await openLagosTrip(page);
}

test("[AC-1] a half-typed expense is still in the form after going home and back, and goes once added", async ({
  page,
}) => {
  await startDinnerAndComeBack(page);

  await expect(page.getByLabel("Description")).toHaveValue("Dinner");
  await expect(page.getByLabel("Amount", { exact: true })).toHaveValue("9000");
  await expect(page.getByText(KEPT_NOTE)).toBeVisible();

  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list")).toContainText("Dinner");
  await expect(page.getByText(KEPT_NOTE)).toHaveCount(0);

  await goHome(page);
  await openLagosTrip(page);
  await expect(page.getByLabel("Description")).toHaveValue("");
  await expect(page.getByLabel("Amount", { exact: true })).toHaveValue("");
  await expect(page.getByText(KEPT_NOTE)).toHaveCount(0);
});

test('[AC-2] "Discard" empties a kept expense, and it does not come back', async ({ page }) => {
  await startDinnerAndComeBack(page);
  await expect(page.getByText(KEPT_NOTE)).toBeVisible();

  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByLabel("Description")).toHaveValue("");
  await expect(page.getByLabel("Amount", { exact: true })).toHaveValue("");
  await expect(page.getByText(KEPT_NOTE)).toHaveCount(0);
  await expect(page.getByTestId("expenses-empty")).toBeVisible();

  await goHome(page);
  await openLagosTrip(page);
  await expect(page.getByLabel("Description")).toHaveValue("");
  await expect(page.getByLabel("Amount", { exact: true })).toHaveValue("");
  await expect(page.getByText(KEPT_NOTE)).toHaveCount(0);
});
