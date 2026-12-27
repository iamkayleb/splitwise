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

// Chi has a part in Dinner without paying it, pays for Snacks only she has, and
// has nothing to do with the Taxi.
async function createLagosTripWithThreeExpenses(page: Page) {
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
  await addExpense(page, {
    description: "Snacks",
    amount: "1500",
    paidBy: "Chi",
    forWhom: ["Chi"],
  });
}

function expenseRows(page: Page) {
  return page.getByTestId("expenses-list").getByRole("listitem");
}

async function expectShown(page: Page, shown: string[], hidden: string[]) {
  await expect(expenseRows(page)).toHaveCount(shown.length);
  for (const description of shown) {
    await expect(expenseRows(page).filter({ hasText: description })).toHaveCount(1);
  }
  for (const description of hidden) {
    await expect(expenseRows(page).filter({ hasText: description })).toHaveCount(0);
  }
}

test('[AC-1] in "Lagos trip", choosing Chi in the Person filter lists Dinner and Snacks but not Taxi', async ({
  page,
}) => {
  await createLagosTripWithThreeExpenses(page);
  await expectShown(page, ["Dinner", "Taxi", "Snacks"], []);

  await page.getByLabel("Filter by person").selectOption({ label: "Chi" });
  await expectShown(page, ["Dinner", "Snacks"], ["Taxi"]);
});

test('[AC-2] with Chi chosen, "snack" lists only Snacks, and Everyone with an empty search lists all three', async ({
  page,
}) => {
  await createLagosTripWithThreeExpenses(page);
  const person = page.getByLabel("Filter by person");
  const search = page.getByRole("searchbox", { name: "Search expenses" });

  await person.selectOption({ label: "Chi" });
  await search.fill("snack");
  await expectShown(page, ["Snacks"], ["Dinner", "Taxi"]);

  await person.selectOption({ label: "Everyone" });
  await search.fill("");
  await expectShown(page, ["Dinner", "Taxi", "Snacks"], []);
});
