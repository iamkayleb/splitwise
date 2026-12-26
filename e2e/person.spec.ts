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

async function createLagosTripWithDinnerAndTaxi(page: Page) {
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
}

async function openChi(page: Page) {
  const balances = page.getByRole("region", { name: "Balances" });
  await balances.getByRole("link", { name: "Chi", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Chi" })).toBeVisible();
}

test('[AC-1] pressing "Chi" under Balances shows what Chi paid, Chi\'s share and the expenses Chi was part of', async ({
  page,
}) => {
  await createLagosTripWithDinnerAndTaxi(page);
  await openChi(page);

  await expect(page).toHaveURL(/#\/groups\/[^/]+\/people\/[^/]+$/);
  await expect(page.getByTestId("person-balance")).toHaveText("Chi owes ₦4,500.00");
  await expect(page.getByTestId("person-total")).toHaveText(["Paid ₦0.00", "Share ₦4,500.00"]);

  const expenses = page.getByTestId("person-expense");
  await expect(expenses).toHaveCount(2);
  await expect(expenses.nth(0)).toContainText("Taxi");
  await expect(expenses.nth(0)).toContainText("₦1,500.00");
  await expect(expenses.nth(1)).toContainText("Dinner");
  await expect(expenses.nth(1)).toContainText("₦3,000.00");

  // And back to the group the person came from.
  await page.getByRole("link", { name: "Back to Lagos trip" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
});

test('[AC-2] after recording "Chi pays Ada" from the settle-up plan, Chi\'s screen shows the payment sent and Chi settled up', async ({
  page,
}) => {
  await createLagosTripWithDinnerAndTaxi(page);

  const settle = page.getByRole("region", { name: "Settle up" });
  await expect(settle.getByTestId("settle-payment")).toContainText(["Chi pays Ada ₦4,500.00"]);
  await settle.getByRole("button", { name: "Record payment: Chi pays Ada", exact: true }).click();
  await expect(settle.getByText("Recorded: Chi paid Ada ₦4,500.00.")).toBeVisible();

  await openChi(page);
  await expect(page.getByTestId("person-balance")).toHaveText("Chi is settled up");
  await expect(page.getByTestId("person-total")).toHaveText([
    "Paid ₦0.00",
    "Share ₦4,500.00",
    "Payments sent ₦4,500.00",
  ]);
  const payments = page.getByRole("region", { name: "Payments" }).getByRole("listitem");
  await expect(payments).toHaveCount(1);
  await expect(payments).toContainText("Chi paid Ada");
  await expect(payments).toContainText("₦4,500.00");
});

test('[AC-3] opening a person who is not in a real group shows "We couldn\'t find that person." and a link home', async ({
  page,
}) => {
  await createAndOpenLagosTrip(page);
  const groupUrl = page.url();
  expect(groupUrl).toMatch(/#\/groups\/[^/]+$/);

  await page.goto(`${groupUrl}/people/nobody`);
  await expect(page.getByText("We couldn't find that person.")).toBeVisible();

  await page.getByRole("link", { name: "All groups" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Split shared costs/ })).toBeVisible();
});
