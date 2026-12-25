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

async function addExpense(page: Page, description: string, amount: string, date: string) {
  await page.getByLabel("Description").fill(description);
  await page.getByLabel("Amount", { exact: true }).fill(amount);
  await page.getByLabel("Date", { exact: true }).fill(date);
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText(description)).toBeVisible();
}

/** Adds Taxi (22 Dec), then Dinner (24 Dec), then Lunch (23 Dec): out of date order. */
async function addThreeOutOfOrder(page: Page) {
  await addExpense(page, "Taxi", "3000", "2026-12-22");
  await addExpense(page, "Dinner", "9000", "2026-12-24");
  await addExpense(page, "Lunch", "4000", "2026-12-23");
}

test("[AC-1] expenses entered out of order read Dinner (24 Dec), Lunch (23 Dec), Taxi (22 Dec), top to bottom", async ({
  page,
}) => {
  await createLagosTrip(page);
  await addThreeOutOfOrder(page);

  const rows = page.getByTestId("expenses-list").getByRole("listitem");
  await expect(rows).toHaveText([
    /^Dinner\s*24 Dec 2026/,
    /^Lunch\s*23 Dec 2026/,
    /^Taxi\s*22 Dec 2026/,
  ]);

  await page.reload();
  await expect(rows).toHaveText([
    /^Dinner\s*24 Dec 2026/,
    /^Lunch\s*23 Dec 2026/,
    /^Taxi\s*22 Dec 2026/,
  ]);
});

test('[AC-2] opening the add form shows today\'s date in "Date"', async ({ page }) => {
  await createLagosTrip(page);

  // "Today" as the browser running the app sees it, in its own timezone.
  const today = await page.evaluate(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  });

  await expect(page.getByRole("heading", { level: 2, name: "Add expense" })).toBeVisible();
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(today);
  await expect(page.getByLabel("Date", { exact: true })).toHaveAttribute("type", "date");

  // After adding an expense on another day, the form is back on today.
  await addExpense(page, "Taxi", "3000", "2026-12-22");
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(today);
});

test('[AC-3] editing "Taxi" to 2026-12-25 moves it to the top of the list', async ({ page }) => {
  await createLagosTrip(page);
  await addThreeOutOfOrder(page);

  await page.getByRole("button", { name: "Edit Taxi" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Edit expense" })).toBeVisible();
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue("2026-12-22");

  await page.getByLabel("Date", { exact: true }).fill("2026-12-25");
  await page.getByRole("button", { name: "Save changes" }).click();

  const rows = page.getByTestId("expenses-list").getByRole("listitem");
  await expect(rows).toHaveText([
    /^Taxi\s*25 Dec 2026/,
    /^Dinner\s*24 Dec 2026/,
    /^Lunch\s*23 Dec 2026/,
  ]);
  await expect(page.getByRole("heading", { level: 2, name: "Add expense" })).toBeVisible();
});
