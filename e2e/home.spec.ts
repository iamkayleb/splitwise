import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

test("[AC-1] a stranger reads what the app does without scrolling", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { level: 1, name: /split shared costs/i }),
  ).toBeInViewport();
  await expect(page.getByText(/who owes whom/i)).toBeInViewport();
});

test("[AC-2] with no groups, the home screen says so instead of showing nothing", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page.getByTestId("groups-empty")).toBeVisible();
  await expect(page.getByRole("heading", { name: /no groups yet/i })).toBeVisible();
});
