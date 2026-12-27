import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

const STEPS = [
  "Make a group and name the people",
  "Add what each person paid",
  "Settle up in the fewest payments",
];

/** Presses "Try an example" on an empty home and waits for Example trip to open. */
async function tryExample(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Try an example" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Example trip" })).toBeVisible();
}

test("[AC-1] a newcomer sees how it works in three steps and opens a filled-in example", async ({
  page,
}) => {
  await page.goto("/");

  const steps = page.getByRole("list", { name: "How it works" }).getByRole("listitem");
  await expect(steps).toHaveText(STEPS);
  await expect(page.getByRole("button", { name: "Try an example" })).toBeVisible();

  await page.getByRole("button", { name: "Try an example" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Example trip" })).toBeVisible();
  // Each row's first paragraph is its description; "Groceries" is also a category.
  const rows = page.getByTestId("expenses-list").locator(":scope > li");
  await expect(rows.locator("p").first()).toBeVisible();
  const descriptions = await rows.evaluateAll((items) =>
    items.map((item) => item.querySelector("p")?.textContent?.trim()),
  );
  expect(descriptions).toEqual(["Dinner", "Taxi", "Groceries"]);
});

test("[AC-2] once the example exists, home lists it and stops showing the steps", async ({
  page,
}) => {
  await tryExample(page);

  await page.getByRole("link", { name: "All groups" }).click();

  await expect(page.getByRole("heading", { name: "Your groups" })).toBeVisible();
  await expect(page.getByTestId("groups-list").getByText("Example trip")).toBeVisible();
  await expect(page.getByRole("list", { name: "How it works" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try an example" })).toHaveCount(0);
});
