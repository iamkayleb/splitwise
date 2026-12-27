import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

async function createLagosTrip(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "New group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New group" })).toBeVisible();

  await page.getByLabel("Group name").fill("Lagos trip");
  await page.getByLabel("Person 1").fill("Ada");
  await page.getByLabel("Person 2").fill("Bayo");
  await page.getByRole("button", { name: "Save group" }).click();
  await expect(page.getByTestId("groups-list").getByText("Lagos trip")).toBeVisible();
}

test('[AC-1] after one reload, Fairshare opens offline showing "Lagos trip", and an expense can still be added', async ({
  page,
  context,
}) => {
  await createLagosTrip(page);

  // The worker installs on the first visit; the reload is the first page load
  // it controls, and that is when it copies the app's files.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
  await expect(page.getByTestId("groups-list").getByText("Lagos trip")).toBeVisible();

  await context.setOffline(true);
  await page.reload();

  await expect(page.getByRole("heading", { level: 1, name: /split shared costs/i })).toBeVisible();
  await page.getByRole("link", { name: /Lagos trip/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();

  await page.getByLabel("Description").fill("Dinner");
  await page.getByLabel("Amount", { exact: true }).fill("9000");
  const paidBy = page.getByRole("group", { name: "Paid by" });
  await paidBy.locator("label", { hasText: "Ada" }).click();
  await expect(paidBy.getByRole("radio", { name: "Ada" })).toBeChecked();
  await page.getByRole("button", { name: "Add expense" }).click();

  const list = page.getByTestId("expenses-list");
  await expect(list.getByText("Dinner")).toBeVisible();
  await expect(list.getByText(/Paid by Ada/)).toBeVisible();
});

test('[AC-2] the page links a manifest named "Fairshare", standalone, with an icon', async ({
  page,
}) => {
  await page.goto("/");

  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBeTruthy();
  const manifestUrl = new URL(href ?? "", page.url());
  const response = await page.request.get(manifestUrl.href);
  expect(response.ok()).toBe(true);

  const manifest = (await response.json()) as {
    name?: string;
    display?: string;
    icons?: Array<{ src: string }>;
  };
  expect(manifest.name).toBe("Fairshare");
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons?.length ?? 0).toBeGreaterThan(0);

  // The icon resolves against the manifest's own address, and is really there.
  const icon = await page.request.get(new URL(manifest.icons?.[0]?.src ?? "", manifestUrl).href);
  expect(icon.ok()).toBe(true);
  expect(icon.headers()["content-type"]).toContain("image/svg+xml");
});
