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

test('[AC-1] a person adds "Dinner" paid by Ada for all three and "Taxi" paid by Bayo for Ada and Bayo, and sees who is owed and who owes', async ({
  page,
}) => {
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

  const balances = page.getByRole("region", { name: "Balances" });
  await expect(balances.getByRole("listitem")).toHaveText([
    "Ada is owed ₦4,500.00",
    "Bayo owes ₦1,500.00",
    "Chi owes ₦3,000.00",
  ]);
  await expect(balances.getByText("No expenses yet")).toHaveCount(0);
});

test("[AC-2] a group with no expenses shows No expenses yet in the Balances section", async ({
  page,
}) => {
  await createAndOpenLagosTrip(page);

  const balances = page.getByRole("region", { name: "Balances" });
  await expect(balances.getByText("No expenses yet")).toBeVisible();
  await expect(balances.getByRole("listitem")).toHaveCount(0);
});
