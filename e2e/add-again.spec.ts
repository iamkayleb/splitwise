import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

async function createLagosTrip(page: Page) {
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

/** Fills in "Taxi" ₦3,000 paid by Bayo for Ada and Bayo, on an earlier day. */
async function fillTaxi(page: Page) {
  await page.getByLabel("Description").fill("Taxi");
  await page.getByLabel("Amount", { exact: true }).fill("3000");
  await page.getByLabel("Date", { exact: true }).fill("2026-01-15");

  const paidBy = page.getByRole("group", { name: "Paid by" });
  await paidBy.locator("label", { hasText: "Bayo" }).click();
  await expect(paidBy.getByRole("radio", { name: "Bayo" })).toBeChecked();

  const forWhom = page.getByRole("group", { name: "For whom" });
  await forWhom.locator("label", { hasText: "Chi" }).click();
  await expect(forWhom.getByRole("checkbox", { name: "Chi" })).not.toBeChecked();
}

/** "Today" as the browser running the app sees it, in its own timezone. */
function browserToday(page: Page): Promise<string> {
  return page.evaluate(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  });
}

test('[AC-1] "Add again: Taxi" fills the form with Taxi, 3000.00, Bayo for Ada and Bayo and today\'s date, and adding it leaves Ada owing Bayo ₦3,000.00', async ({
  page,
}) => {
  await createLagosTrip(page);
  await fillTaxi(page);
  await page.getByRole("button", { name: "Add expense" }).click();

  const expenses = page.getByTestId("expenses-list");
  await expect(expenses.getByRole("listitem")).toHaveCount(1);
  await expect(expenses.getByText("Taxi")).toBeVisible();

  await page.getByRole("button", { name: "Add again: Taxi" }).click();

  // A new expense, not an edit of the old one.
  await expect(page.getByRole("heading", { level: 2, name: "Add expense" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save changes" })).toHaveCount(0);
  await expect(page.getByLabel("Description")).toHaveValue("Taxi");
  await expect(page.getByLabel("Description")).toBeFocused();
  await expect(page.getByLabel("Amount", { exact: true })).toHaveValue("3000.00");
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(await browserToday(page));
  await expect(
    page.getByRole("group", { name: "Paid by" }).getByRole("radio", { name: "Bayo" }),
  ).toBeChecked();
  const forWhom = page.getByRole("group", { name: "For whom" });
  await expect(forWhom.getByRole("checkbox", { name: "Ada" })).toBeChecked();
  await expect(forWhom.getByRole("checkbox", { name: "Bayo" })).toBeChecked();
  await expect(forWhom.getByRole("checkbox", { name: "Chi" })).not.toBeChecked();

  await page.getByRole("button", { name: "Add expense" }).click();

  await expect(expenses.getByRole("listitem")).toHaveCount(2);
  await expect(expenses.getByText("Taxi")).toHaveCount(2);
  await expect(
    page.getByRole("region", { name: "Settle up" }).getByTestId("settle-payment"),
  ).toHaveText(["Ada pays Bayo ₦3,000.00"]);

  await page.reload();
  await expect(expenses.getByText("Taxi")).toHaveCount(2);
});

test("[AC-2] adding again an expense split by exact amounts fills the same parts, and the original is unchanged after the copy is added", async ({
  page,
}) => {
  await createLagosTrip(page);
  await fillTaxi(page);

  const howToSplit = page.getByRole("group", { name: "How to split" });
  await howToSplit.locator("label", { hasText: "Exact amounts" }).click();
  const parts = page.getByRole("group", { name: "Each person's part" });
  await parts.getByLabel("Ada").fill("1000");
  await parts.getByLabel("Bayo").fill("2000");
  await page.getByRole("button", { name: "Add expense" }).click();

  const expenses = page.getByTestId("expenses-list");
  await expect(expenses.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByLabel("Description")).toHaveValue("");

  await page.getByRole("button", { name: "Add again: Taxi" }).click();

  await expect(howToSplit.getByRole("radio", { name: "Exact amounts" })).toBeChecked();
  await expect(parts.getByLabel("Ada")).toHaveValue("1000.00");
  await expect(parts.getByLabel("Bayo")).toHaveValue("2000.00");
  await expect(page.getByText("Left to assign: ₦0.00")).toBeVisible();

  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(expenses.getByRole("listitem")).toHaveCount(2);

  // The original, still on its earlier day, opens for editing exactly as it was saved.
  const original = expenses.getByRole("listitem").last();
  await original.getByRole("button", { name: "Edit Taxi" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Edit expense" })).toBeVisible();
  await expect(page.getByLabel("Description")).toHaveValue("Taxi");
  await expect(page.getByLabel("Amount", { exact: true })).toHaveValue("3000.00");
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue("2026-01-15");
  await expect(
    page.getByRole("group", { name: "Paid by" }).getByRole("radio", { name: "Bayo" }),
  ).toBeChecked();
  await expect(howToSplit.getByRole("radio", { name: "Exact amounts" })).toBeChecked();
  await expect(parts.getByLabel("Ada")).toHaveValue("1000.00");
  await expect(parts.getByLabel("Bayo")).toHaveValue("2000.00");
  await page.getByRole("button", { name: "Cancel" }).click();

  // Each Taxi has Ada owing ₦1,000 to Bayo, so two of them make ₦2,000.
  await expect(
    page.getByRole("region", { name: "Settle up" }).getByTestId("settle-payment"),
  ).toHaveText(["Ada pays Bayo ₦2,000.00"]);
});
