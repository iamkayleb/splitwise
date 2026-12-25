import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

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

async function addExpense(
  page: Page,
  {
    description,
    amount,
    paidBy,
    forWhom,
  }: {
    description: string;
    amount: string;
    paidBy: string;
    forWhom: string[];
  },
) {
  await page.getByLabel("Description").fill(description);
  await page.getByLabel("Amount", { exact: true }).fill(amount);

  const paidByGroup = page.getByRole("group", { name: "Paid by" });
  await paidByGroup.locator("label", { hasText: paidBy }).click();
  await expect(paidByGroup.getByRole("radio", { name: paidBy })).toBeChecked();

  const forWhomGroup = page.getByRole("group", { name: "For whom" });
  for (const name of ["Ada", "Bayo", "Chi"]) {
    const box = forWhomGroup.getByRole("checkbox", { name });
    if ((await box.isChecked()) !== forWhom.includes(name)) {
      await forWhomGroup.locator("label", { hasText: name }).click();
    }
    if (forWhom.includes(name)) await expect(box).toBeChecked();
    else await expect(box).not.toBeChecked();
  }

  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText(description)).toBeVisible();
}

async function addDinnerAndTaxi(page: Page) {
  await createAndOpenLagosTrip(page);
  await addExpense(page, {
    description: "Dinner",
    amount: "9000",
    paidBy: "Ada",
    forWhom: ["Ada", "Bayo", "Chi"],
  });
  await addExpense(page, {
    description: "Taxi",
    amount: "3000",
    paidBy: "Bayo",
    forWhom: ["Ada", "Bayo"],
  });
}

/** Presses the row's Delete button, then the confirming Delete. */
async function deleteExpense(page: Page, description: string) {
  await page.getByRole("button", { name: `Delete ${description}` }).click();
  const confirm = page.getByRole("group", { name: "Delete this expense?" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
}

test('[AC-1] a person deletes "Taxi" after confirming, keeps "Dinner", and sees Ada owed ₦6,000.00', async ({
  page,
}) => {
  await addDinnerAndTaxi(page);
  await deleteExpense(page, "Taxi");

  const expenses = page.getByTestId("expenses-list");
  await expect(expenses.getByText("Taxi")).toHaveCount(0);
  await expect(expenses.getByText("Dinner")).toBeVisible();

  const balances = page.getByRole("region", { name: "Balances" });
  await expect(balances.getByRole("listitem")).toHaveText([
    "Ada is owed ₦6,000.00",
    "Bayo owes ₦3,000.00",
    "Chi owes ₦3,000.00",
  ]);
});

test('[AC-2] after deleting "Taxi", reloading still shows "Dinner" and not "Taxi"', async ({
  page,
}) => {
  await addDinnerAndTaxi(page);
  await deleteExpense(page, "Taxi");
  await expect(page.getByTestId("expenses-list").getByText("Taxi")).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
  const expenses = page.getByTestId("expenses-list");
  await expect(expenses.getByText("Dinner")).toBeVisible();
  await expect(expenses.getByText("Taxi")).toHaveCount(0);
});

test('[AC-3] pressing "Delete Dinner" then "Cancel" keeps "Dinner", also after a reload', async ({
  page,
}) => {
  await addDinnerAndTaxi(page);

  await page.getByRole("button", { name: "Delete Dinner" }).click();
  const confirm = page.getByRole("group", { name: "Delete this expense?" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Cancel" }).click();

  await expect(confirm).toHaveCount(0);
  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete Dinner" })).toBeFocused();

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toBeVisible();
});

test("[AC-5] deleting the last expense shows No expenses yet and Everyone is settled up", async ({
  page,
}) => {
  await addDinnerAndTaxi(page);
  await deleteExpense(page, "Taxi");
  await deleteExpense(page, "Dinner");

  await expect(page.getByTestId("expenses-list")).toHaveCount(0);
  const expenses = page.getByRole("region", { name: "Expenses" });
  await expect(expenses.getByText("No expenses yet")).toBeVisible();
  const balances = page.getByRole("region", { name: "Balances" });
  await expect(balances.getByText("No expenses yet")).toBeVisible();
  const settleUp = page.getByRole("region", { name: "Settle up" });
  await expect(settleUp.getByText("Everyone is settled up")).toBeVisible();
});
