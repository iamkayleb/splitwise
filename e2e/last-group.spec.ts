import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

async function createGroup(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("link", { name: "New group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New group" })).toBeVisible();

  await page.getByLabel("Group name").fill(name);
  await page.getByLabel("Person 1").fill("Ada");
  await page.getByLabel("Person 2").fill("Bayo");
  await page.getByRole("button", { name: "Save group" }).click();

  await expect(page.getByRole("heading", { level: 1, name: /split shared costs/i })).toBeVisible();
}

async function openLagosTripAndGoHome(page: Page) {
  await createGroup(page, "Lagos trip");
  await createGroup(page, "Office lunch");

  await page
    .getByTestId("groups-list")
    .getByRole("link", { name: /Lagos trip/ })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();

  await page.getByRole("link", { name: "All groups" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /split shared costs/i })).toBeVisible();
}

test('[AC-1] after opening "Lagos trip" and going home, "Continue with Lagos trip" opens it', async ({
  page,
}) => {
  await openLagosTripAndGoHome(page);

  const resume = page.getByRole("link", { name: "Continue with Lagos trip" });
  await expect(resume).toBeVisible();
  await expect(page.getByRole("link", { name: /^Continue with/ })).toHaveCount(1);

  await resume.click();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
});

test('[AC-2] the "Continue with Lagos trip" link is still shown after reloading home', async ({
  page,
}) => {
  await openLagosTripAndGoHome(page);

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: /split shared costs/i })).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue with Lagos trip" })).toBeVisible();
});

test('[AC-3] groups that were never opened show no "Continue with" link', async ({ page }) => {
  await createGroup(page, "Lagos trip");
  await createGroup(page, "Office lunch");

  await page.reload();
  await expect(page.getByTestId("groups-list").getByRole("link")).toHaveCount(2);
  await expect(page.getByText(/Continue with/)).toHaveCount(0);
});
