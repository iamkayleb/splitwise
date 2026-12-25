import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

const CAKE = "Includes Bayo's birthday cake";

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

async function addDinnerWithCake(page: Page) {
  await page.getByLabel("Description").fill("Dinner");
  await page.getByLabel("Amount", { exact: true }).fill("18000");
  await page.getByLabel("Note").fill(CAKE);
  await expect(page.getByText(`${200 - CAKE.length} characters left`)).toBeVisible();
  await page.getByRole("button", { name: "Add expense" }).click();
}

function row(page: Page, description: string) {
  return page.getByTestId("expenses-list").getByRole("listitem").filter({ hasText: description });
}

test(`[AC-1] "Dinner" ₦18,000 added with the note "${CAKE}" shows it under its row`, async ({
  page,
}) => {
  await createLagosTrip(page);
  await addDinnerWithCake(page);

  await expect(row(page, "Dinner")).toContainText("₦18,000.00");
  await expect(row(page, "Dinner").getByText(CAKE)).toBeVisible();
  await expect(page.getByLabel("Note")).toHaveValue("");
  await expect(page.getByText("200 characters left")).toBeVisible();

  await page.reload();
  await expect(row(page, "Dinner").getByText(CAKE)).toBeVisible();
});

test("[AC-2] editing Dinner to clear the note and saving removes it from the row", async ({
  page,
}) => {
  await createLagosTrip(page);
  await addDinnerWithCake(page);
  await expect(row(page, "Dinner").getByText(CAKE)).toBeVisible();

  await page.getByRole("button", { name: "Edit Dinner" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Edit expense" })).toBeVisible();
  await expect(page.getByLabel("Note")).toHaveValue(CAKE);
  await page.getByLabel("Note").fill("");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(row(page, "Dinner")).toContainText("₦18,000.00");
  await expect(row(page, "Dinner")).not.toContainText(CAKE);

  await page.reload();
  await expect(row(page, "Dinner")).toContainText("₦18,000.00");
  await expect(row(page, "Dinner")).not.toContainText(CAKE);
});

test('[AC-3] a 201-character note is refused with "Keep the note to 200 characters."', async ({
  page,
}) => {
  await createLagosTrip(page);

  await page.getByLabel("Description").fill("Dinner");
  await page.getByLabel("Amount", { exact: true }).fill("18000");
  await page.getByLabel("Note").fill("x".repeat(201));
  await expect(page.getByText("1 character too many")).toBeVisible();
  await page.getByRole("button", { name: "Add expense" }).click();

  await expect(page.getByRole("alert")).toHaveText("Keep the note to 200 characters.");
  await expect(page.getByLabel("Note")).toBeFocused();
  await expect(page.getByTestId("expenses-empty")).toBeVisible();
});
