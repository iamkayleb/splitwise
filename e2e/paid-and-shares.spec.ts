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

test('[AC-1] a person adds "Dinner" paid by Ada for all three and "Taxi" paid by Bayo for Bayo and Chi, and sees what each person paid and what their share was', async ({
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
    forWhom: ["Bayo", "Chi"],
  });

  const rows = page.getByRole("region", { name: "Paid and shares" }).getByRole("listitem");
  await expect(rows).toHaveCount(3);
  const expected: [string, string, string][] = [
    ["Ada", "Paid ₦9,000.00", "Share ₦3,000.00"],
    ["Bayo", "Paid ₦3,000.00", "Share ₦4,500.00"],
    ["Chi", "Paid ₦0.00", "Share ₦4,500.00"],
  ];
  for (const [index, [name, paid, share]] of expected.entries()) {
    const row = rows.nth(index);
    await expect(row.getByText(name, { exact: true })).toBeVisible();
    await expect(row.getByText(paid, { exact: true })).toBeVisible();
    await expect(row.getByText(share, { exact: true })).toBeVisible();
  }
});

test('[AC-2] a group with no expenses shows no "Paid and shares" section', async ({ page }) => {
  await createAndOpenLagosTrip(page);

  await expect(page.getByRole("region", { name: "Balances" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Paid and shares" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Paid and shares" })).toHaveCount(0);
});
