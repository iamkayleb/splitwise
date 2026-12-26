import { readFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

const HEADER = "Date,Description,Category,Paid by,Amount,Currency,Split between,Note";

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

async function openSettings(page: Page) {
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Group settings" })).toBeVisible();
}

test('[AC-1] "Dinner" ₦9,000 paid by Ada for all three downloads as lagos-trip-expenses.csv with the header and a Dinner row', async ({
  page,
}) => {
  await createAndOpenLagosTrip(page);

  await page.getByLabel("Description").fill("Dinner");
  await page.getByLabel("Amount", { exact: true }).fill("9000");
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(
    page.getByTestId("expenses-list").getByRole("listitem").filter({ hasText: "Dinner" }),
  ).toContainText("₦9,000.00");

  await openSettings(page);

  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download expenses (CSV)" }).click();
  const download = await downloading;

  expect(download.suggestedFilename()).toBe("lagos-trip-expenses.csv");
  const text = await readFile(await download.path(), "utf8");
  const lines = text.split("\r\n");
  expect(lines[0]).toBe(HEADER);
  expect(lines).toHaveLength(2);
  const dinner = lines[1] ?? "";
  for (const part of ["Dinner", "Ada", "9000.00", "NGN", "Ada; Bayo; Chi"]) {
    expect(dinner).toContain(part);
  }
});

test('[AC-2] a group with no expenses shows no "Download expenses (CSV)" button on its settings page', async ({
  page,
}) => {
  await createAndOpenLagosTrip(page);
  await expect(page.getByTestId("expenses-empty")).toBeVisible();

  await openSettings(page);

  await expect(page.getByRole("button", { name: "Add person" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Download expenses (CSV)" })).toHaveCount(0);
});
