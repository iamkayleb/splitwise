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

test('[AC-1] a person creates "Lagos trip", opens Settings, renames it to "Lagos trip 2027", and sees it on the group page and home list after reload', async ({
  page,
}) => {
  await createAndOpenLagosTrip(page);

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Group settings" })).toBeVisible();
  await expect(page.getByLabel("Group name")).toHaveValue("Lagos trip");

  await page.getByLabel("Group name").fill("Lagos trip 2027");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip 2027" })).toBeVisible();

  await page.getByRole("link", { name: "All groups" }).click();
  await page.reload();

  const list = page.getByTestId("groups-list");
  await expect(list.getByText("Lagos trip 2027")).toBeVisible();
  await expect(list.getByText("Lagos trip", { exact: true })).toHaveCount(0);
});

test('[AC-2] clearing the name and pressing "Save" shows "Give the group a name.", stays on settings, and leaves the old name unchanged', async ({
  page,
}) => {
  await createAndOpenLagosTrip(page);

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Group settings" })).toBeVisible();

  await page.getByLabel("Group name").fill("   ");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("alert")).toHaveText("Give the group a name.");
  await expect(page.getByRole("heading", { level: 1, name: "Group settings" })).toBeVisible();

  await page.getByRole("link", { name: "Back to group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
});

test('[AC-3] "Back to group" returns to the group page without changing the name', async ({
  page,
}) => {
  await createAndOpenLagosTrip(page);

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Group settings" })).toBeVisible();

  await page.getByLabel("Group name").fill("Abuja trip");
  await page.getByRole("link", { name: "Back to group" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
});
