import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

async function createGroup(page: Page, name: string, people: string[]) {
  await page.goto("/");
  await page.getByRole("link", { name: "New group" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "New group" })).toBeVisible();

  await page.getByLabel("Group name").fill(name);
  for (const [index, person] of people.entries()) {
    await page.getByLabel(`Person ${index + 1}`).fill(person);
  }
  await page.locator("label").filter({ hasText: "NGN" }).click();
  await page.getByRole("button", { name: "Save group" }).click();
  await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
}

async function openLagosTripWithDinner(page: Page) {
  await createGroup(page, "Lagos trip", ["Ada", "Bayo", "Chi"]);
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

async function askToRecordAll(page: Page) {
  const settle = page.getByRole("region", { name: "Settle up" });
  await expect(settle.getByTestId("settle-payment")).toHaveText([
    "Bayo pays Ada ₦3,000.00",
    "Chi pays Ada ₦3,000.00",
  ]);
  await settle.getByRole("button", { name: "Record all payments" }).click();
  const question = settle.getByRole("group", { name: "Record 2 payments totalling ₦6,000.00?" });
  await expect(question).toBeVisible();
  return question;
}

async function recordAll(page: Page) {
  await openLagosTripWithDinner(page);
  const question = await askToRecordAll(page);
  await question.getByRole("button", { name: "Record all" }).click();
}

test("[AC-1] \"Record all payments\" on Lagos trip records Bayo's and Chi's ₦3,000.00 to Ada in one step", async ({
  page,
}) => {
  await recordAll(page);

  const settle = page.getByRole("region", { name: "Settle up" });
  await expect(settle.getByText("Everyone is settled up")).toBeVisible();
  await expect(settle.getByTestId("settle-payment")).toHaveCount(0);

  const payments = page.getByRole("region", { name: "Payments" });
  await expect(payments.getByText("Bayo paid Ada ₦3,000.00")).toBeVisible();
  await expect(payments.getByText("Chi paid Ada ₦3,000.00")).toBeVisible();

  // The payments are stored, not just shown.
  await page.reload();
  await expect(
    page.getByRole("region", { name: "Settle up" }).getByText("Everyone is settled up"),
  ).toBeVisible();
});

test("[AC-2] pressing Cancel records nothing and the plan still shows both payments", async ({
  page,
}) => {
  await openLagosTripWithDinner(page);
  const question = await askToRecordAll(page);
  await question.getByRole("button", { name: "Cancel" }).click();

  const settle = page.getByRole("region", { name: "Settle up" });
  await expect(question).toHaveCount(0);
  await expect(settle.getByTestId("settle-payment")).toHaveText([
    "Bayo pays Ada ₦3,000.00",
    "Chi pays Ada ₦3,000.00",
  ]);
  await expect(settle.getByRole("button", { name: "Record all payments" })).toBeFocused();

  const payments = page.getByRole("region", { name: "Payments" });
  await expect(payments.getByText(/ paid /)).toHaveCount(0);
});

test('[AC-3] after recording all payments, home shows "Settled" next to Lagos trip and no tag on a group with no expenses', async ({
  page,
}) => {
  await createGroup(page, "Flat", ["Dee", "Eze"]);
  await recordAll(page);
  await expect(
    page.getByRole("region", { name: "Settle up" }).getByText("Everyone is settled up"),
  ).toBeVisible();

  await page.getByRole("link", { name: "All groups" }).click();
  const list = page.getByTestId("groups-list");
  const lagos = list.getByRole("listitem").filter({ hasText: "Lagos trip" });
  const flat = list.getByRole("listitem").filter({ hasText: "Flat" });
  await expect(lagos.getByTestId("settled-tag")).toHaveText("Settled");
  await expect(flat.getByTestId("settled-tag")).toHaveCount(0);
  await expect(flat.getByText("Settled")).toHaveCount(0);
});
