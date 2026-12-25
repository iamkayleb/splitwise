import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

async function createLagosTripWithDinner(page: Page) {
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
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toBeVisible();
}

async function openSettings(page: Page) {
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Group settings" })).toBeVisible();
}

async function addChiInSettings(page: Page) {
  await openSettings(page);

  const field = page.getByLabel("Add a person");
  await field.fill("Chi");
  await page.getByRole("button", { name: "Add person" }).click();

  // Adding someone stays on the settings screen, clears the field and keeps focus in it.
  await expect(page.getByRole("heading", { level: 1, name: "Group settings" })).toBeVisible();
  await expect(page.getByTestId("people-list").getByRole("listitem").last()).toContainText("Chi");
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();

  await page.getByRole("link", { name: "Back to group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
}

function balanceFor(page: Page, name: string) {
  return page.getByTestId("balances-list").getByRole("listitem").filter({ hasText: name });
}

test("[AC-1] a person adds Chi to Lagos trip after Dinner, and Chi is settled up while Ada and Bayo's balances stay the same", async ({
  page,
}) => {
  await createLagosTripWithDinner(page);
  await addChiInSettings(page);

  await expect(balanceFor(page, "Ada")).toHaveText("Ada is owed ₦4,500.00");
  await expect(balanceFor(page, "Bayo")).toHaveText("Bayo owes ₦4,500.00");
  await expect(balanceFor(page, "Chi")).toHaveText("Chi is settled up");

  await page.reload();
  await expect(balanceFor(page, "Chi")).toHaveText("Chi is settled up");
});

test('[AC-2] after Chi joins, "Taxi" ₦3,000 paid by Chi split between all three shows Chi is owed ₦2,000.00', async ({
  page,
}) => {
  await createLagosTripWithDinner(page);
  await addChiInSettings(page);

  await page.getByLabel("Description").fill("Taxi");
  await page.getByLabel("Amount", { exact: true }).fill("3000");
  const paidBy = page.getByRole("group", { name: "Paid by" });
  await paidBy.locator("label", { hasText: "Chi" }).click();
  await expect(paidBy.getByRole("radio", { name: "Chi" })).toBeChecked();
  const forWhom = page.getByRole("group", { name: "For whom" });
  for (const name of ["Ada", "Bayo", "Chi"]) {
    await expect(forWhom.getByRole("checkbox", { name })).toBeChecked();
  }
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText("Taxi")).toBeVisible();

  await expect(balanceFor(page, "Chi")).toHaveText("Chi is owed ₦2,000.00");
  await expect(balanceFor(page, "Ada")).toHaveText("Ada is owed ₦3,500.00");
  await expect(balanceFor(page, "Bayo")).toHaveText("Bayo owes ₦5,500.00");
});

test('[AC-3] adding "bayo" shows the duplicate-name message and adds nobody', async ({ page }) => {
  await createLagosTripWithDinner(page);
  await openSettings(page);

  const field = page.getByLabel("Add a person");
  await field.fill("bayo");
  await page.getByRole("button", { name: "Add person" }).click();

  await expect(page.getByRole("alert")).toHaveText(
    '"Bayo" is already in this group. Give each person a different name.',
  );
  await expect(field).toHaveValue("bayo");
  await expect(field).toBeFocused();
  await expect(page.getByTestId("people-list").getByRole("listitem")).toHaveCount(2);

  await page.reload();
  await expect(page.getByTestId("people-list").getByRole("listitem")).toHaveCount(2);
  await page.getByRole("link", { name: "Back to group" }).click();
  await expect(page.getByTestId("balances-list").getByRole("listitem")).toHaveCount(2);
});
