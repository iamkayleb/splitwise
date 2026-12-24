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

const createLagosTrip = (page: Page) =>
  createGroup(page, { name: "Lagos trip", currency: "NGN", people: ["Ada", "Bayo", "Chi"] });

const createOfficeLunch = (page: Page) =>
  createGroup(page, { name: "Office lunch", currency: "USD", people: ["Dee", "Eke"] });

/** Opens the group from home and returns the address it lives at. */
async function openGroup(page: Page, name: string): Promise<string> {
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return page.url();
}

/** Presses "Delete group" in the Danger zone, and returns the confirmation it opens. */
async function askToDeleteGroup(page: Page, name: string) {
  const dangerZone = page.getByRole("region", { name: "Danger zone" });
  await dangerZone.getByRole("button", { name: "Delete group" }).click();
  const confirm = dangerZone.getByRole("group", {
    name: `Delete ${name}? This can't be undone.`,
  });
  await expect(confirm).toBeVisible();
  return confirm;
}

async function deleteGroup(page: Page, name: string) {
  const confirm = await askToDeleteGroup(page, name);
  await confirm.getByRole("button", { name: "Delete group" }).click();
}

async function expectHome(page: Page) {
  await expect(page.getByRole("heading", { level: 1, name: /split shared costs/i })).toBeVisible();
}

test('[AC-1] a person deletes "Lagos trip" after confirming and lands home, which lists only "Office lunch"', async ({
  page,
}) => {
  await createLagosTrip(page);
  await createOfficeLunch(page);
  await openGroup(page, "Lagos trip");

  await deleteGroup(page, "Lagos trip");

  await expectHome(page);
  const list = page.getByTestId("groups-list");
  await expect(list.getByText("Office lunch")).toBeVisible();
  await expect(list.getByText("Lagos trip")).toHaveCount(0);
});

test('[AC-2] after deleting "Lagos trip", a reload still lists only "Office lunch" and its address shows Group not found', async ({
  page,
}) => {
  await createLagosTrip(page);
  await createOfficeLunch(page);
  const lagosAddress = await openGroup(page, "Lagos trip");
  await deleteGroup(page, "Lagos trip");
  await expectHome(page);

  await page.reload();
  await expectHome(page);
  const list = page.getByTestId("groups-list");
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list.getByText("Office lunch")).toBeVisible();
  await expect(list.getByText("Lagos trip")).toHaveCount(0);

  await page.goto(lagosAddress);
  await expect(page.getByRole("heading", { level: 1, name: "Group not found" })).toBeVisible();
});

test('[AC-3] pressing "Delete group" then "Cancel" keeps the group, and home still lists it', async ({
  page,
}) => {
  await createLagosTrip(page);
  await openGroup(page, "Lagos trip");

  const confirm = await askToDeleteGroup(page, "Lagos trip");
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();

  await page.getByRole("link", { name: "All groups" }).click();
  await expectHome(page);
  await expect(page.getByTestId("groups-list").getByText("Lagos trip")).toBeVisible();

  await page.reload();
  await expect(page.getByTestId("groups-list").getByText("Lagos trip")).toBeVisible();
});

test("[AC-5] deleting the only group shows the No groups yet empty state", async ({ page }) => {
  await createLagosTrip(page);
  await openGroup(page, "Lagos trip");

  await deleteGroup(page, "Lagos trip");

  await expectHome(page);
  await expect(page.getByTestId("groups-empty")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No groups yet" })).toBeVisible();
  await expect(page.getByTestId("groups-list")).toHaveCount(0);
});
