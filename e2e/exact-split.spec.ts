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

/** Fills in "Dinner" ₦9,000 paid by Ada for Ada and Bayo, split by the given exact parts. */
async function fillExactDinner(page: Page, ada: string, bayo: string) {
  await page.getByLabel("Description").fill("Dinner");
  await page.getByLabel("Amount", { exact: true }).fill("9000");

  const paidBy = page.getByRole("group", { name: "Paid by" });
  await paidBy.locator("label", { hasText: "Ada" }).click();
  await expect(paidBy.getByRole("radio", { name: "Ada" })).toBeChecked();

  const forWhom = page.getByRole("group", { name: "For whom" });
  for (const name of ["Ada", "Bayo"]) {
    await expect(forWhom.getByRole("checkbox", { name })).toBeChecked();
  }

  const howToSplit = page.getByRole("group", { name: "How to split" });
  await howToSplit.locator("label", { hasText: "Exact amounts" }).click();
  await expect(howToSplit.getByRole("radio", { name: "Exact amounts" })).toBeChecked();

  const parts = page.getByRole("group", { name: "Each person's part" });
  await expect(parts.getByText("Left to assign: ₦9,000.00")).toBeVisible();
  await parts.getByLabel("Ada").fill(ada);
  await parts.getByLabel("Bayo").fill(bayo);
}

test('[AC-1] a person splits "Dinner" ₦9,000 as Ada ₦6,000 and Bayo ₦3,000 and sees Ada owed ₦3,000.00', async ({
  page,
}) => {
  await createLagosTrip(page);
  await fillExactDinner(page, "6000", "3000");
  await expect(page.getByText("Left to assign: ₦0.00")).toBeVisible();

  await page.getByRole("button", { name: "Add expense" }).click();

  const expenses = page.getByTestId("expenses-list");
  await expect(expenses.getByRole("listitem")).toHaveCount(1);
  await expect(expenses.getByText("₦9,000.00")).toBeVisible();

  const balances = page.getByRole("region", { name: "Balances" });
  await expect(balances.getByRole("listitem")).toHaveText([
    "Ada is owed ₦3,000.00",
    "Bayo owes ₦3,000.00",
  ]);
});

test('[AC-2] parts of ₦6,000 and ₦2,000 for a ₦9,000 expense are refused with "The amounts add up to ₦8,000.00, not ₦9,000.00." and nothing is added', async ({
  page,
}) => {
  await createLagosTrip(page);
  await fillExactDinner(page, "6000", "2000");
  await expect(page.getByText("Left to assign: ₦1,000.00")).toBeVisible();

  await page.getByRole("button", { name: "Add expense" }).click();

  await expect(page.getByRole("alert")).toHaveText(
    "The amounts add up to ₦8,000.00, not ₦9,000.00.",
  );
  await expect(page.getByTestId("expenses-empty")).toBeVisible();
  await expect(page.getByTestId("balances-empty")).toBeVisible();
  await expect(page.getByLabel("Description")).toHaveValue("Dinner");

  await page.reload();
  await expect(page.getByTestId("expenses-empty")).toBeVisible();
});

test("[AC-3] editing the exact-split Dinner shows its parts, and changing them to ₦4,500 each leaves Ada owed ₦4,500.00", async ({
  page,
}) => {
  await createLagosTrip(page);
  await fillExactDinner(page, "6000", "3000");
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toBeVisible();

  await page.getByRole("button", { name: "Edit Dinner" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Edit expense" })).toBeVisible();
  await expect(
    page.getByRole("group", { name: "How to split" }).getByRole("radio", { name: "Exact amounts" }),
  ).toBeChecked();
  const parts = page.getByRole("group", { name: "Each person's part" });
  await expect(parts.getByLabel("Ada")).toHaveValue("6000.00");
  await expect(parts.getByLabel("Bayo")).toHaveValue("3000.00");

  await parts.getByLabel("Ada").fill("4500");
  await parts.getByLabel("Bayo").fill("4500");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByRole("heading", { level: 2, name: "Add expense" })).toBeVisible();
  await expect(page.getByTestId("expenses-list").getByRole("listitem")).toHaveCount(1);

  const balances = page.getByRole("region", { name: "Balances" });
  await expect(balances.getByRole("listitem")).toHaveText([
    "Ada is owed ₦4,500.00",
    "Bayo owes ₦4,500.00",
  ]);

  await page.reload();
  await expect(balances.getByRole("listitem")).toHaveText([
    "Ada is owed ₦4,500.00",
    "Bayo owes ₦4,500.00",
  ]);
});
