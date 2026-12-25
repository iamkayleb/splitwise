import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

async function createGroup(page: Page, name: string, people: string[]) {
  await page.goto("/");
  await page.getByRole("link", { name: "New group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New group" })).toBeVisible();

  await page.getByLabel("Group name").fill(name);
  for (const [i, person] of people.entries()) {
    await page.getByLabel(`Person ${i + 1}`).fill(person);
  }
  await page.locator("label").filter({ hasText: "NGN" }).click();
  await page.getByRole("button", { name: "Save group" }).click();

  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

/** "Lagos trip" (Ada, Bayo, Chi) with "Dinner" ₦9,000 paid by Ada, split between Ada and Bayo. */
async function createLagosTripWithDinner(page: Page) {
  await createGroup(page, "Lagos trip", ["Ada", "Bayo", "Chi"]);

  await page.getByLabel("Description").fill("Dinner");
  await page.getByLabel("Amount", { exact: true }).fill("9000");
  const paidBy = page.getByRole("group", { name: "Paid by" });
  await paidBy.locator("label", { hasText: "Ada" }).click();
  await expect(paidBy.getByRole("radio", { name: "Ada" })).toBeChecked();
  const forWhom = page.getByRole("group", { name: "For whom" });
  await forWhom.locator("label", { hasText: "Chi" }).click();
  await expect(forWhom.getByRole("checkbox", { name: "Chi" })).not.toBeChecked();
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toBeVisible();
}

async function openSettings(page: Page) {
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Group settings" })).toBeVisible();
}

function personRow(page: Page, name: string) {
  return page
    .getByTestId("people-list")
    .getByRole("listitem")
    .filter({ has: page.getByText(name, { exact: true }) });
}

test("[AC-1] a person removes Chi from Lagos trip after confirming, and Chi is gone from Settings and from who an expense is split between", async ({
  page,
}) => {
  await createLagosTripWithDinner(page);
  await openSettings(page);

  await personRow(page, "Chi").getByRole("button", { name: "Remove Chi" }).click();
  const question = page.getByRole("group", { name: "Remove Chi from Lagos trip?" });
  await expect(question).toBeVisible();
  await question.getByRole("button", { name: "Remove", exact: true }).click();

  // Removing stays on the settings screen.
  await expect(page.getByRole("heading", { level: 1, name: "Group settings" })).toBeVisible();
  const people = page.getByTestId("people-list").getByRole("listitem");
  await expect(people).toHaveCount(2);
  await expect(page.getByTestId("people-list")).not.toContainText("Chi");

  await page.reload();
  await expect(people).toHaveCount(2);
  await expect(page.getByTestId("people-list")).not.toContainText("Chi");

  await page.getByRole("link", { name: "Back to group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
  const forWhom = page.getByRole("group", { name: "For whom" });
  await expect(forWhom.getByRole("checkbox")).toHaveCount(2);
  await expect(forWhom.getByRole("checkbox", { name: "Chi" })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Paid by" }).getByRole("radio")).toHaveCount(2);
  // Dinner and the balances are as they were.
  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toBeVisible();
  await expect(page.getByTestId("balances-list").getByRole("listitem")).toHaveCount(2);
});

test("[AC-2] Ada's and Bayo's rows say they are in an expense, so they can't be removed, and offer no Remove button", async ({
  page,
}) => {
  await createLagosTripWithDinner(page);
  await openSettings(page);

  for (const name of ["Ada", "Bayo"]) {
    const row = personRow(page, name);
    await expect(row).toContainText(`${name} is in an expense, so they can't be removed.`);
    await expect(row.getByRole("button", { name: /Remove/ })).toHaveCount(0);
  }
  await expect(personRow(page, "Chi").getByRole("button", { name: "Remove Chi" })).toBeVisible();
});

test('[AC-3] in a two-person group with no expenses, removing either person is refused with "A group needs at least 2 people."', async ({
  page,
}) => {
  await createGroup(page, "Office lunch", ["Ada", "Bayo"]);
  await openSettings(page);

  for (const name of ["Ada", "Bayo"]) {
    const row = personRow(page, name);
    await row.getByRole("button", { name: `Remove ${name}` }).click();
    await expect(row.getByRole("alert")).toHaveText("A group needs at least 2 people.");
    await expect(page.getByRole("group", { name: /from Office lunch\?/ })).toHaveCount(0);
  }

  await page.reload();
  await expect(page.getByTestId("people-list").getByRole("listitem")).toHaveCount(2);
});
