import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

/** Creates a group through the new-group screen, then lands back on home. */
async function createGroup(
  page: Page,
  { name, currency, people }: { name: string; currency: string; people: string[] },
) {
  await page.goto("/");
  await page.getByRole("link", { name: "New group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New group" })).toBeVisible();

  await page.getByLabel("Group name").fill(name);
  for (const [i, person] of people.entries()) {
    const field = page.getByLabel(`Person ${i + 1}`);
    if ((await field.count()) === 0) {
      await page.getByRole("button", { name: "Add another person" }).click();
    }
    await field.fill(person);
  }
  await page.locator("label").filter({ hasText: currency }).click();
  await expect(page.getByRole("radio", { name: new RegExp(currency) })).toBeChecked();
  await page.getByRole("button", { name: "Save group" }).click();

  await expect(page.getByTestId("groups-list").getByText(name)).toBeVisible();
}

async function createBothGroups(page: Page) {
  await createGroup(page, { name: "Lagos trip", currency: "NGN", people: ["Ada", "Bayo", "Chi"] });
  await createGroup(page, { name: "Office lunch", currency: "USD", people: ["Dee", "Eke"] });
}

/** Presses "Clear all data" on home, and returns the confirmation it opens. */
async function askToClear(page: Page) {
  await page.getByRole("button", { name: "Clear all data" }).click();
  const confirm = page.getByRole("group", {
    name: "Delete all 2 groups from this phone? This can't be undone.",
  });
  await expect(confirm).toBeVisible();
  await expect(confirm.getByRole("button", { name: "Cancel" })).toBeFocused();
  return confirm;
}

async function expectNoGroups(page: Page) {
  await expect(page.getByRole("heading", { level: 2, name: "No groups yet" })).toBeVisible();
  await expect(page.getByTestId("groups-list")).toHaveCount(0);
  await expect(page.getByTestId("continue-group")).toHaveCount(0);
  // Nothing is left to clear, so the button goes with the groups.
  await expect(page.getByRole("button", { name: "Clear all data" })).toHaveCount(0);
}

test('[AC-1] a person clears "Lagos trip" and "Office lunch" after confirming, and home shows No groups yet', async ({
  page,
}) => {
  await createBothGroups(page);

  const confirm = await askToClear(page);
  await confirm.getByRole("button", { name: "Delete everything" }).click();

  await expectNoGroups(page);
});

test("[AC-2] after clearing all data, a reload still shows No groups yet", async ({ page }) => {
  await createBothGroups(page);
  // Visit a group, so the "Continue with" shortcut is remembered before clearing.
  await page.getByRole("link", { name: /Lagos trip/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
  await page.goto("/");
  await expect(page.getByTestId("continue-group")).toContainText("Lagos trip");

  const confirm = await askToClear(page);
  await confirm.getByRole("button", { name: "Delete everything" }).click();
  await expectNoGroups(page);

  await page.reload();
  await expectNoGroups(page);
});

test('[AC-3] pressing "Clear all data" then "Cancel" keeps both groups', async ({ page }) => {
  await createBothGroups(page);

  const confirm = await askToClear(page);
  await confirm.getByRole("button", { name: "Cancel" }).click();

  await expect(confirm).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Clear all data" })).toBeFocused();
  const list = page.getByTestId("groups-list");
  await expect(list.getByText("Lagos trip")).toBeVisible();
  await expect(list.getByText("Office lunch")).toBeVisible();

  await page.reload();
  await expect(list.getByText("Lagos trip")).toBeVisible();
  await expect(list.getByText("Office lunch")).toBeVisible();
});
