import { readFile } from "node:fs/promises";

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

/** Presses "Back up all groups" and returns the downloaded file's name and text. */
async function backUp(page: Page): Promise<{ name: string; text: string }> {
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Back up all groups" }).click();
  const download = await downloading;
  const path = await download.path();
  return { name: download.suggestedFilename(), text: await readFile(path, "utf8") };
}

/** Presses "Restore from backup" and chooses a file holding `text`. */
async function chooseFile(page: Page, text: string) {
  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Restore from backup" }).click();
  const chooser = await choosing;
  await chooser.setFiles({
    name: "fairshare-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(text),
  });
}

async function deleteGroup(page: Page, name: string) {
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  const dangerZone = page.getByRole("region", { name: "Danger zone" });
  await dangerZone.getByRole("button", { name: "Delete group" }).click();
  await dangerZone
    .getByRole("group", { name: `Delete ${name}? This can't be undone.` })
    .getByRole("button", { name: "Delete group" })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: /split shared costs/i })).toBeVisible();
}

const groupNames = (page: Page) =>
  page.getByTestId("groups-list").locator("li a span.font-semibold");

test('[AC-1] a person backs up "Lagos trip" and "Office lunch", deletes one, and restores both', async ({
  page,
}) => {
  await createLagosTrip(page);
  await createOfficeLunch(page);

  const backup = await backUp(page);
  expect(backup.name).toMatch(/^fairshare-backup-\d{4}-\d{2}-\d{2}\.json$/);

  await deleteGroup(page, "Lagos trip");
  await expect(groupNames(page)).toHaveText(["Office lunch"]);

  await chooseFile(page, backup.text);
  const confirm = page.getByRole("group", {
    name: "Restore 2 groups? This replaces the groups on this phone.",
  });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Restore" }).click();

  await expect(page.getByText("Restored 2 groups.")).toBeVisible();
  await expect(groupNames(page)).toHaveText(["Office lunch", "Lagos trip"]);

  // Restored for good, not only on screen.
  await page.reload();
  await expect(groupNames(page)).toHaveText(["Office lunch", "Lagos trip"]);
});

test("[AC-2] choosing a backup and pressing Cancel leaves home unchanged", async ({ page }) => {
  await createLagosTrip(page);
  await createOfficeLunch(page);
  const backup = await backUp(page);
  await deleteGroup(page, "Lagos trip");

  await chooseFile(page, backup.text);
  const confirm = page.getByRole("group", {
    name: "Restore 2 groups? This replaces the groups on this phone.",
  });
  await confirm.getByRole("button", { name: "Cancel" }).click();

  await expect(confirm).toBeHidden();
  await expect(page.getByText(/Restored/)).toHaveCount(0);
  await expect(groupNames(page)).toHaveText(["Office lunch"]);
  await page.reload();
  await expect(groupNames(page)).toHaveText(["Office lunch"]);
});

test('[AC-3] choosing a file containing "hello" says it is not a backup and changes nothing', async ({
  page,
}) => {
  await createLagosTrip(page);

  await chooseFile(page, "hello");

  await expect(page.getByRole("alert")).toHaveText("That file isn't a Fairshare backup.");
  await expect(page.getByRole("group", { name: /^Restore/ })).toHaveCount(0);
  await expect(groupNames(page)).toHaveText(["Lagos trip"]);
  await page.reload();
  await expect(groupNames(page)).toHaveText(["Lagos trip"]);
});

test("restore is offered with no groups, and backup only once there is one", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Restore from backup" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Back up all groups" })).toHaveCount(0);
});
