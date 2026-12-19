import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

/** Fills the new-group form the way a person would, one field at a time. */
async function fillGroup(page: Page, name: string, people: string[]) {
  await page.getByLabel("Group name").fill(name);
  for (const [i, person] of people.entries()) {
    const field = page.getByLabel(`Person ${i + 1}`);
    if ((await field.count()) === 0) {
      await page.getByRole("button", { name: "Add another person" }).click();
    }
    await field.fill(person);
  }
}

async function createLagosTrip(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "New group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New group" })).toBeVisible();

  await fillGroup(page, "Lagos trip", ["Ada", "Bayo", "Chi"]);
  await page.locator("label").filter({ hasText: "NGN" }).click();
  await expect(page.getByRole("radio", { name: /NGN/ })).toBeChecked();
  await page.getByRole("button", { name: "Save group" }).click();
}

const storedGroups = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("fairshare") ?? "null"));

test("[AC-1] a person creates a group of three and sees it on the home screen", async ({
  page,
}) => {
  await createLagosTrip(page);

  await expect(page.getByRole("heading", { level: 1, name: /split shared costs/i })).toBeVisible();
  const list = page.getByTestId("groups-list");
  await expect(list.getByText("Lagos trip")).toBeVisible();
  await expect(list.getByText("3 people")).toBeVisible();
  await expect(list.getByText("NGN")).toBeVisible();
  await expect(page.getByTestId("groups-empty")).toHaveCount(0);
});

test("[AC-2] a saved group is still there after the page is reloaded", async ({ page }) => {
  await createLagosTrip(page);
  await expect(page.getByTestId("groups-list").getByText("Lagos trip")).toBeVisible();

  await page.reload();

  await expect(page.getByTestId("groups-list").getByText("Lagos trip")).toBeVisible();
  await expect(page.getByTestId("groups-list").getByText("3 people")).toBeVisible();
});

test.describe("[AC-3] saving is refused, saying what to fix, and nothing is saved", () => {
  const cases = [
    { when: "the group name is blank", name: "   ", people: ["Ada", "Bayo"], says: /name/i },
    {
      when: "fewer than 2 people are named",
      name: "Lagos trip",
      people: ["Ada"],
      says: /at least 2 people/i,
    },
    {
      when: "two people have the same name, ignoring case and spaces",
      name: "Lagos trip",
      people: ["Ada", "Bayo", "  ada "],
      says: /named twice/i,
    },
  ];

  for (const c of cases) {
    test(`[AC-3] when ${c.when}`, async ({ page }) => {
      await page.goto("/#/new");
      await fillGroup(page, c.name, c.people);
      await page.getByRole("button", { name: "Save group" }).click();

      await expect(page.getByRole("alert")).toHaveText(c.says);
      await expect(page.getByRole("heading", { level: 1, name: "New group" })).toBeVisible();
      expect(await storedGroups(page)).toBeNull();

      // Nothing reached the home screen either.
      await page.getByRole("link", { name: "Cancel" }).click();
      await expect(page.getByTestId("groups-empty")).toBeVisible();
    });
  }
});
