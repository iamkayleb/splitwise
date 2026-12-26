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

async function addExpense(
  page: Page,
  {
    description,
    amount,
    category,
    paidBy,
    note,
  }: { description: string; amount: string; category: string; paidBy: string; note?: string },
) {
  await page.getByLabel("Description").fill(description);
  await page.getByLabel("Amount", { exact: true }).fill(amount);
  await page.getByLabel("Category", { exact: true }).selectOption(category);

  const paidByGroup = page.getByRole("group", { name: "Paid by" });
  await paidByGroup.locator("label", { hasText: paidBy }).click();
  await expect(paidByGroup.getByRole("radio", { name: paidBy })).toBeChecked();

  if (note) await page.getByLabel("Note").fill(note);
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText(description)).toBeVisible();
}

// Ada pays for both taxis and Bayo for dinner, each split between both, so the
// balances are not zero and would change if the filter narrowed them.
async function createLagosTripWithThreeExpenses(page: Page) {
  await createLagosTrip(page);
  await addExpense(page, {
    description: "Taxi to airport",
    amount: "3000",
    category: "Transport",
    paidBy: "Ada",
  });
  await addExpense(page, {
    description: "Dinner",
    amount: "18000",
    category: "Food and drink",
    paidBy: "Bayo",
    note: "Bayo's birthday",
  });
  await addExpense(page, {
    description: "Taxi home",
    amount: "2000",
    category: "Transport",
    paidBy: "Ada",
  });
}

function expenseRows(page: Page) {
  return page.getByTestId("expenses-list").getByRole("listitem");
}

function balanceRows(page: Page) {
  return page.getByRole("region", { name: "Balances" }).getByRole("listitem");
}

test('[AC-1] in "Lagos trip", searching "taxi" shows only the two taxis and "birthday" shows only Dinner', async ({
  page,
}) => {
  await createLagosTripWithThreeExpenses(page);
  await expect(expenseRows(page)).toHaveCount(3);

  const search = page.getByRole("searchbox", { name: "Search expenses" });
  await search.fill("taxi");
  await expect(expenseRows(page)).toHaveCount(2);
  await expect(expenseRows(page).filter({ hasText: "Taxi to airport" })).toHaveCount(1);
  await expect(expenseRows(page).filter({ hasText: "Taxi home" })).toHaveCount(1);
  await expect(expenseRows(page).filter({ hasText: "Dinner" })).toHaveCount(0);

  await search.fill("birthday");
  await expect(expenseRows(page)).toHaveCount(1);
  await expect(expenseRows(page)).toContainText("Dinner");
  await expect(expenseRows(page)).toContainText("Bayo's birthday");
});

test('[AC-2] the "Food and drink" filter shows only Dinner and leaves the balances unchanged', async ({
  page,
}) => {
  await createLagosTripWithThreeExpenses(page);

  // Ada paid ₦5,000 and Bayo ₦18,000 of ₦23,000 split evenly.
  await expect(balanceRows(page)).toHaveText(["Ada owes ₦6,500.00", "Bayo is owed ₦6,500.00"]);
  const unfiltered = await balanceRows(page).allTextContents();

  await page.getByLabel("Filter by category").selectOption("Food and drink");
  await expect(expenseRows(page)).toHaveCount(1);
  await expect(expenseRows(page)).toContainText("Dinner");

  await expect(balanceRows(page)).toHaveText(unfiltered);
});

test('[AC-3] searching "hotel" shows "No expenses match." and "Clear search" brings back all three', async ({
  page,
}) => {
  await createLagosTripWithThreeExpenses(page);

  const search = page.getByRole("searchbox", { name: "Search expenses" });
  await search.fill("hotel");
  await expect(page.getByText("No expenses match.")).toBeVisible();
  await expect(page.getByTestId("expenses-list")).toHaveCount(0);

  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.getByText("No expenses match.")).toHaveCount(0);
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await expect(expenseRows(page)).toHaveCount(3);
  for (const description of ["Taxi to airport", "Dinner", "Taxi home"]) {
    await expect(expenseRows(page).filter({ hasText: description })).toHaveCount(1);
  }
});
