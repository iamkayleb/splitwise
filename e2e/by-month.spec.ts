import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

async function createFlat(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "New group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New group" })).toBeVisible();

  await page.getByLabel("Group name").fill("Flat");
  await page.getByLabel("Person 1").fill("Ada");
  await page.getByLabel("Person 2").fill("Bayo");
  await page.locator("label").filter({ hasText: "NGN" }).click();
  await page.getByRole("button", { name: "Save group" }).click();

  await page.getByRole("link", { name: /Flat/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Flat" })).toBeVisible();
}

async function addExpense(page: Page, description: string, amount: string, date: string) {
  await page.getByLabel("Description").fill(description);
  await page.getByLabel("Amount", { exact: true }).fill(amount);
  await page.getByLabel("Date", { exact: true }).fill(date);
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText(description)).toBeVisible();
}

test('[AC-1] "By month" lists December 2026 (₦13,500.00, 2 expenses) above November 2026 (₦100,000.00, 1 expense)', async ({
  page,
}) => {
  await createFlat(page);
  await addExpense(page, "Rent", "100000", "2026-11-01");
  await addExpense(page, "Power", "12000", "2026-12-03");
  await addExpense(page, "Water", "1500", "2026-12-10");

  const section = page.getByRole("region", { name: "By month" });
  await expect(section.getByRole("heading", { level: 2, name: "By month" })).toBeVisible();

  const rows = section.getByRole("listitem");
  const expected = [
    /^December 2026 — ₦13,500\.00\s*2 expenses$/,
    /^November 2026 — ₦100,000\.00\s*1 expense$/,
  ];
  await expect(rows).toHaveText(expected);

  await page.reload();
  await expect(rows).toHaveText(expected);
});

test('[AC-2] a group whose expenses are all in one month shows no "By month" section', async ({
  page,
}) => {
  await createFlat(page);
  await addExpense(page, "Power", "12000", "2026-12-03");
  await addExpense(page, "Water", "1500", "2026-12-10");

  await expect(page.getByRole("heading", { level: 2, name: "Paid and shares" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "By month" })).toHaveCount(0);
  await expect(page.getByTestId("by-month-list")).toHaveCount(0);
});
