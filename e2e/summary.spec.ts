import { expect, test, type Page } from "@playwright/test";

test.use({
  viewport: { width: 390, height: 844 },
  permissions: ["clipboard-read", "clipboard-write"],
});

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

  const paidByGroup = page.getByRole("group", { name: "Paid by" });
  await paidByGroup.locator("label", { hasText: "Ada" }).click();
  await expect(paidByGroup.getByRole("radio", { name: "Ada" })).toBeChecked();

  const forWhomGroup = page.getByRole("group", { name: "For whom" });
  for (const name of ["Ada", "Bayo", "Chi"]) {
    const box = forWhomGroup.getByRole("checkbox", { name });
    if (!(await box.isChecked())) {
      await forWhomGroup.locator("label", { hasText: name }).click();
    }
    await expect(box).toBeChecked();
  }

  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toBeVisible();
}

async function copySummary(page: Page) {
  await createAndOpenLagosTrip(page);
  await addDinnerPaidByAdaForAll(page);

  const settleUp = page.getByRole("region", { name: "Settle up" });
  await settleUp.getByRole("button", { name: "Copy summary" }).click();
  await expect(settleUp.getByRole("status")).toHaveText("Summary copied");
}

test('[AC-1] a person adds "Dinner" to "Lagos trip", presses Copy summary, and sees Summary copied', async ({
  page,
}) => {
  await copySummary(page);
});

test("[AC-2] after copying, the clipboard holds the group name and both settle-up payments", async ({
  page,
}) => {
  await copySummary(page);

  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard).toContain("Lagos trip");
  expect(clipboard).toContain("Bayo pays Ada ₦3,000.00");
  expect(clipboard).toContain("Chi pays Ada ₦3,000.00");
});

test("[AC-3] a group with no expenses offers no Copy summary button", async ({ page }) => {
  await createAndOpenLagosTrip(page);

  const settleUp = page.getByRole("region", { name: "Settle up" });
  await expect(settleUp.getByText("Everyone is settled up")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy summary" })).toHaveCount(0);
});
