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

test('[AC-1] a person adds "Dinner" and "Taxi" and sees the two settle-up payments', async ({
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

  const settle = page.getByRole("region", { name: "Settle up" });
  await expect(settle.getByRole("listitem")).toHaveCount(2);
  await expect(settle.getByTestId("settle-payment")).toHaveText([
    "Chi pays Ada ₦3,000.00",
    "Bayo pays Ada ₦1,500.00",
  ]);
  await expect(settle.getByText("Everyone is settled up")).toHaveCount(0);
});

test("[AC-2] a group whose balances are all 0 shows Everyone is settled up", async ({ page }) => {
  await createAndOpenLagosTrip(page);

  const settle = page.getByRole("region", { name: "Settle up" });
  await expect(settle.getByText("Everyone is settled up")).toBeVisible();
  await expect(settle.getByRole("listitem")).toHaveCount(0);

  await addExpense(page, {
    description: "Water",
    amount: "500",
    paidBy: "Ada",
    forWhom: ["Ada"],
  });

  await expect(settle.getByText("Everyone is settled up")).toBeVisible();
  await expect(settle.getByRole("listitem")).toHaveCount(0);
});
