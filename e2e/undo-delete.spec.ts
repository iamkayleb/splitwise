import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

/** Creates "Lagos trip" (Ada, Bayo) in naira and adds "Dinner" ₦9,000 paid by Ada for both. */
async function lagosTripWithDinner(page: Page) {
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
  const forWhom = page.getByRole("group", { name: "For whom" });
  await expect(forWhom.getByRole("checkbox", { name: "Ada" })).toBeChecked();
  await expect(forWhom.getByRole("checkbox", { name: "Bayo" })).toBeChecked();
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toBeVisible();
}

/** Presses "Delete Dinner", then the confirming Delete. */
async function deleteDinner(page: Page) {
  await page.getByRole("button", { name: "Delete Dinner" }).click();
  const confirm = page.getByRole("group", { name: "Delete this expense?" });
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("No expenses yet").first()).toBeVisible();
}

test('[AC-1] a person deletes "Dinner", presses Undo, and Bayo again owes Ada ₦4,500.00, also after a reload', async ({
  page,
}) => {
  await lagosTripWithDinner(page);
  await deleteDinner(page);

  const notice = page.getByRole("status").filter({ hasText: "Deleted “Dinner”." });
  await expect(notice).toHaveText("Deleted “Dinner”.");
  await page.getByRole("button", { name: "Undo" }).click();

  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toBeVisible();
  await expect(notice).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
  const balances = page.getByRole("region", { name: "Balances" });
  await expect(balances.getByRole("listitem")).toHaveText([
    "Ada is owed ₦4,500.00",
    "Bayo owes ₦4,500.00",
  ]);
  const settleUp = page.getByRole("region", { name: "Settle up" });
  await expect(settleUp.getByText("Bayo pays Ada ₦4,500.00")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toHaveCount(1);
  await expect(balances.getByRole("listitem")).toHaveText([
    "Ada is owed ₦4,500.00",
    "Bayo owes ₦4,500.00",
  ]);
});

test('[AC-2] after deleting "Dinner" and waiting over 10 seconds, the notice is gone and "Dinner" stays deleted after a reload', async ({
  page,
}) => {
  await page.clock.install();
  await lagosTripWithDinner(page);
  await deleteDinner(page);

  const notice = page.getByRole("status").filter({ hasText: "Deleted “Dinner”." });
  await expect(notice).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();

  await page.clock.runFor(10_500);

  await expect(notice).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
  await expect(page.getByTestId("expenses-list")).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
  await expect(page.getByTestId("expenses-list")).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Expenses" }).getByText("No expenses yet"),
  ).toBeVisible();
});
