import { expect, test, type Page } from "@playwright/test";

import { largeGroup } from "../src/lib/fixtures/largeGroup";
import { serializeGroups } from "../src/lib/storage";

test.use({ viewport: { width: 390, height: 844 } });

const group = largeGroup();

/** Restores a backup holding only the large group through the home screen. */
async function restoreLargeGroup(page: Page) {
  await page.goto("/");
  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Restore from backup" }).click();
  const chooser = await choosing;
  await chooser.setFiles({
    name: "fairshare-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(serializeGroups([group])),
  });

  const confirm = page.getByRole("group", { name: /^Restore 1 group\?/ });
  await confirm.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("Restored 1 group.")).toBeVisible();
}

/**
 * Waits, checking on every frame, until the page shows `expenses` expense rows
 * and `balances` balance rows, and returns how long that took in milliseconds.
 * Checking every frame rather than on Playwright's back-off keeps the polling
 * itself out of the measurement.
 */
async function msUntilRows(
  page: Page,
  startedAt: number,
  { expenses, balances }: { expenses: number; balances: number },
): Promise<number> {
  await page.waitForFunction(
    ({ expenses, balances }) =>
      document.querySelectorAll('[data-testid="expenses-list"] > li').length === expenses &&
      document.querySelectorAll('[data-testid="balances-list"] > li').length === balances,
    { expenses, balances },
    { polling: "raf" },
  );
  return Date.now() - startedAt;
}

function expenseRows(page: Page) {
  return page.getByTestId("expenses-list").getByRole("listitem");
}

function balanceRows(page: Page) {
  return page.getByRole("region", { name: "Balances" }).getByRole("listitem");
}

async function openLargeGroup(page: Page): Promise<number> {
  const startedAt = Date.now();
  await page.getByRole("link", { name: new RegExp(group.name) }).click();
  const elapsed = await msUntilRows(page, startedAt, {
    expenses: group.expenses.length,
    balances: group.people.length,
  });
  await expect(page.getByRole("heading", { level: 1, name: group.name })).toBeVisible();
  return elapsed;
}

test("[AC-2] after restoring a 12-person, 200-expense group, opening it shows every expense and balance within 1,500 ms", async ({
  page,
}) => {
  await restoreLargeGroup(page);

  const elapsed = await openLargeGroup(page);
  expect(elapsed).toBeLessThan(1_500);

  await expect(expenseRows(page)).toHaveCount(200);
  await expect(balanceRows(page)).toHaveCount(12);
  for (const person of group.people) {
    await expect(balanceRows(page).filter({ hasText: person.name })).toHaveCount(1);
  }
});

test("[AC-3] in the 200-expense group, typing one expense's description shows only that expense within 500 ms", async ({
  page,
}) => {
  await restoreLargeGroup(page);
  await openLargeGroup(page);

  const target = group.expenses[136]!;
  const search = page.getByRole("searchbox", { name: "Search expenses" });

  const startedAt = Date.now();
  await search.fill(target.description);
  const elapsed = await msUntilRows(page, startedAt, {
    expenses: 1,
    balances: group.people.length,
  });
  expect(elapsed).toBeLessThan(500);

  await expect(expenseRows(page)).toHaveCount(1);
  await expect(expenseRows(page)).toContainText(target.description);
});
