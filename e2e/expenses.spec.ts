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

async function addDinnerExpense(page: Page) {
  await page.getByLabel("Description").fill("Dinner");
  await page.getByLabel("Amount", { exact: true }).fill("9000");

  const paidBy = page.getByRole("group", { name: "Paid by" });
  await paidBy.locator("label", { hasText: "Ada" }).click();
  await expect(paidBy.getByRole("radio", { name: "Ada" })).toBeChecked();

  const forWhom = page.getByRole("group", { name: "For whom" });
  for (const name of ["Ada", "Bayo", "Chi"]) {
    await expect(forWhom.getByRole("checkbox", { name })).toBeChecked();
  }

  await page.getByRole("button", { name: "Add expense" }).click();
}

const storedExpenses = (page: Page) =>
  page.evaluate(() => {
    const raw = localStorage.getItem("fairshare");
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { groups?: Array<{ expenses?: unknown[] }> };
    return parsed.groups?.[0]?.expenses ?? [];
  });

test('[AC-1] a person creates "Lagos trip", opens it, adds "Dinner" for 9000 paid by Ada for all three, and sees it listed', async ({
  page,
}) => {
  await createAndOpenLagosTrip(page);
  await addDinnerExpense(page);

  const list = page.getByTestId("expenses-list");
  await expect(list.getByText("Dinner")).toBeVisible();
  await expect(list.getByText("₦9,000.00")).toBeVisible();
  await expect(list.getByText("Ada")).toBeVisible();
  await expect(list.getByText(/Paid by Ada/)).toBeVisible();
  await expect(page.getByTestId("expenses-empty")).toHaveCount(0);
});

test('[AC-2] after adding "Dinner", reloading the group page still shows it', async ({ page }) => {
  await createAndOpenLagosTrip(page);
  await addDinnerExpense(page);
  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toBeVisible();

  await page.reload();

  const list = page.getByTestId("expenses-list");
  await expect(list.getByText("Dinner")).toBeVisible();
  await expect(list.getByText("₦9,000.00")).toBeVisible();
  await expect(list.getByText("Ada")).toBeVisible();
});

test.describe("[AC-3] adding an expense is refused, saying what to fix, and nothing is saved", () => {
  test("[AC-3] when the description is blank", async ({ page }) => {
    await createAndOpenLagosTrip(page);
    await page.getByLabel("Description").fill("   ");
    await page.getByLabel("Amount", { exact: true }).fill("9000");
    await page.getByRole("button", { name: "Add expense" }).click();

    await expect(page.getByRole("alert")).toHaveText(/what the expense was for/i);
    await expect(page.getByTestId("expenses-empty")).toBeVisible();
    await expect(page.getByTestId("expenses-list")).toHaveCount(0);
    expect(await storedExpenses(page)).toEqual([]);
  });

  for (const [amount, message] of [
    ["", "Enter an amount."],
    ["0", "Enter an amount greater than zero."],
    ["-3", "Enter an amount greater than zero."],
    ["abc", "Use digits only, such as 9000 or 12.50."],
    ["1.234", "Use at most two decimal places."],
  ] as const) {
    test(`[AC-3] when the amount is invalid (${JSON.stringify(amount)})`, async ({ page }) => {
      await createAndOpenLagosTrip(page);
      await page.getByLabel("Description").fill("Dinner");
      await page.getByLabel("Amount", { exact: true }).fill(amount);
      await page.getByRole("button", { name: "Add expense" }).click();

      await expect(page.getByRole("alert")).toHaveText(message);
      await expect(page.getByTestId("expenses-empty")).toBeVisible();
      await expect(page.getByTestId("expenses-list")).toHaveCount(0);
      expect(await storedExpenses(page)).toEqual([]);
    });
  }

  test('[AC-3] when nobody is selected under "for whom"', async ({ page }) => {
    await createAndOpenLagosTrip(page);
    await page.getByLabel("Description").fill("Dinner");
    await page.getByLabel("Amount", { exact: true }).fill("9000");

    const forWhom = page.getByRole("group", { name: "For whom" });
    for (const name of ["Ada", "Bayo", "Chi"]) {
      await forWhom.locator("label", { hasText: name }).click();
      await expect(forWhom.getByRole("checkbox", { name })).not.toBeChecked();
    }

    await page.getByRole("button", { name: "Add expense" }).click();

    await expect(page.getByRole("alert")).toHaveText(/at least one person/i);
    await expect(page.getByTestId("expenses-empty")).toBeVisible();
    await expect(page.getByTestId("expenses-list")).toHaveCount(0);
    expect(await storedExpenses(page)).toEqual([]);
  });
});
