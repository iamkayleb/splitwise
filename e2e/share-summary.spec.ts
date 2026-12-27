import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

declare global {
  interface Window {
    sharedData?: ShareData[];
  }
}

// Gives the page a share menu that records what it was asked to share, and
// either resolves (shared) or rejects: with AbortError when the person closes
// it, or with NotAllowedError for a failure, which falls back to copying.
async function stubShareMenu(page: Page, outcome: "share" | "close" | "fail") {
  await page.addInitScript((outcome) => {
    window.sharedData = [];
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: (data: ShareData) => {
        window.sharedData?.push(data);
        if (outcome === "share") return Promise.resolve();
        const name = outcome === "close" ? "AbortError" : "NotAllowedError";
        return Promise.reject(new DOMException("Share did not happen", name));
      },
    });
  }, outcome);
}

// Takes the share menu away, as on a desktop browser that has none.
async function removeShareMenu(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
  });
}

async function createLagosTripWithDinner(page: Page) {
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

  await page.getByLabel("Description").fill("Dinner");
  await page.getByLabel("Amount", { exact: true }).fill("9000");

  const paidByGroup = page.getByRole("group", { name: "Paid by" });
  await paidByGroup.locator("label", { hasText: "Ada" }).click();
  await expect(paidByGroup.getByRole("radio", { name: "Ada" })).toBeChecked();

  const forWhomGroup = page.getByRole("group", { name: "For whom" });
  for (const name of ["Ada", "Bayo", "Chi"]) {
    const box = forWhomGroup.getByRole("checkbox", { name });
    if (!(await box.isChecked())) {
      await forWhomGroup.locator("label", { hasText: name }).click();
    }
    await expect(box).toBeChecked();
  }

  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toBeVisible();
}

test('[AC-1] with a share menu, Share summary sends "Lagos trip" and both settle-up payments to it', async ({
  page,
}) => {
  await stubShareMenu(page, "share");
  await createLagosTripWithDinner(page);

  const settleUp = page.getByRole("region", { name: "Settle up" });
  await settleUp.getByRole("button", { name: "Share summary" }).click();

  await expect.poll(() => page.evaluate(() => window.sharedData?.length)).toBe(1);
  const [shared] = await page.evaluate(() => window.sharedData ?? []);
  expect(shared?.title).toBe("Lagos trip");
  expect(shared?.text).toContain("Bayo pays Ada ₦3,000.00");
  expect(shared?.text).toContain("Chi pays Ada ₦3,000.00");
});

test("[AC-2] without a share menu, the group offers Copy summary and no Share summary", async ({
  page,
}) => {
  await removeShareMenu(page);
  await createLagosTripWithDinner(page);

  const settleUp = page.getByRole("region", { name: "Settle up" });
  await expect(settleUp.getByRole("button", { name: "Copy summary" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share summary" })).toHaveCount(0);
});

test("[AC-3] closing the share menu without sharing shows no error and keeps Share summary", async ({
  page,
}) => {
  await stubShareMenu(page, "close");
  await createLagosTripWithDinner(page);

  const settleUp = page.getByRole("region", { name: "Settle up" });
  await settleUp.getByRole("button", { name: "Share summary" }).click();

  await expect.poll(() => page.evaluate(() => window.sharedData?.length)).toBe(1);
  await expect(settleUp.getByRole("status")).toHaveText("");
  await expect(page.getByLabel("Summary", { exact: true })).toHaveCount(0);
  await expect(settleUp.getByRole("button", { name: "Share summary" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy summary" })).toHaveCount(0);
});

test.describe("when the share menu fails", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test("a share failure other than closing copies the summary instead", async ({ page }) => {
    await stubShareMenu(page, "fail");
    await createLagosTripWithDinner(page);

    const settleUp = page.getByRole("region", { name: "Settle up" });
    await settleUp.getByRole("button", { name: "Share summary" }).click();
    await expect(settleUp.getByRole("status")).toHaveText("Summary copied");

    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toContain("Bayo pays Ada ₦3,000.00");
  });
});
