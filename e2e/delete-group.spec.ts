import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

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

async function openGroup(page: Page, name: string) {
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

async function deleteOpenedGroup(page: Page, name: string) {
  await page.getByRole("button", { name: "Delete group" }).click();
  const confirm = page.getByRole("group", {
    name: `Delete ${name}? This can't be undone.`,
  });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Delete group" }).click();
}

test('[AC-1] deleting "Lagos trip" returns home with "Office lunch" and not "Lagos trip"', async ({
  page,
}) => {
  await createGroup(page, { name: "Lagos trip", currency: "NGN", people: ["Ada", "Bayo", "Chi"] });
  await createGroup(page, { name: "Office lunch", currency: "USD", people: ["Dee", "Eke"] });

  await openGroup(page, "Lagos trip");
  await deleteOpenedGroup(page, "Lagos trip");

  await expect(page.getByRole("heading", { level: 1, name: /split shared costs/i })).toBeVisible();
  const list = page.getByTestId("groups-list");
  await expect(list.getByText("Office lunch")).toBeVisible();
  await expect(list.getByText("Lagos trip")).toHaveCount(0);
});

test('[AC-2] after deleting "Lagos trip", reloading still shows only "Office lunch" and visiting its address shows Group not found', async ({
  page,
}) => {
  await createGroup(page, { name: "Lagos trip", currency: "NGN", people: ["Ada", "Bayo", "Chi"] });
  await createGroup(page, { name: "Office lunch", currency: "USD", people: ["Dee", "Eke"] });

  await openGroup(page, "Lagos trip");
  const deletedGroupUrl = page.url();
  await deleteOpenedGroup(page, "Lagos trip");

  await expect(page.getByRole("heading", { level: 1, name: /split shared costs/i })).toBeVisible();
  await page.reload();

  const list = page.getByTestId("groups-list");
  await expect(list.getByText("Office lunch")).toBeVisible();
  await expect(list.getByText("Lagos trip")).toHaveCount(0);

  await page.goto(deletedGroupUrl);
  await expect(page.getByRole("heading", { level: 1, name: "Group not found" })).toBeVisible();
});

test('[AC-3] pressing "Delete group" then "Cancel" keeps the group on the home screen', async ({
  page,
}) => {
  await createGroup(page, { name: "Lagos trip", currency: "NGN", people: ["Ada", "Bayo", "Chi"] });
  await openGroup(page, "Lagos trip");

  await page.getByRole("button", { name: "Delete group" }).click();
  const confirm = page.getByRole("group", {
    name: "Delete Lagos trip? This can't be undone.",
  });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Cancel" }).click();

  await expect(confirm).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete group" })).toBeFocused();

  await page.getByRole("link", { name: "All groups" }).click();
  await expect(page.getByTestId("groups-list").getByText("Lagos trip")).toBeVisible();
});

test('[AC-5] deleting the only group shows the "No groups yet" empty state', async ({ page }) => {
  await createGroup(page, { name: "Lagos trip", currency: "NGN", people: ["Ada", "Bayo", "Chi"] });
  await openGroup(page, "Lagos trip");
  await deleteOpenedGroup(page, "Lagos trip");

  await expect(page.getByTestId("groups-empty")).toBeVisible();
  await expect(page.getByRole("heading", { name: /no groups yet/i })).toBeVisible();
  await expect(page.getByTestId("groups-list")).toHaveCount(0);
});
