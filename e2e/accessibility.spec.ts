import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * Accessibility — an axe scan of every screen, with the WCAG 2.1 A and AA
 * rules. A serious or critical violation fails the test and is listed in the
 * failure message; minor and moderate findings are out of scope (issue #89).
 *
 * No rule is disabled and no element is excluded. If a finding is a false
 * positive, say so on the pull request with the rule id rather than silencing
 * it here.
 *
 * Each test starts from an empty store and creates its data through the
 * interface.
 */

test.use({ viewport: { width: 390, height: 844 } });

const WCAG_21_A_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectNoSeriousViolations(page: Page, screen: string) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_21_A_AA).analyze();
  const blocking = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  const report = blocking
    .map((v) => {
      const targets = v.nodes.map((n) => `    - ${n.target.join(" ")}`).join("\n");
      return `  [${v.impact}] ${v.id}: ${v.help} (${v.helpUrl})\n${targets}`;
    })
    .join("\n");
  expect(
    blocking.map((v) => v.id),
    `${screen} has serious or critical violations:\n${report}`,
  ).toEqual([]);
}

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

async function addExpense(
  page: Page,
  {
    description,
    amount,
    paidBy,
    forWhom,
  }: { description: string; amount: string; paidBy: string; forWhom: string[] },
) {
  await page.getByLabel("Description").fill(description);
  await page.getByLabel("Amount", { exact: true }).fill(amount);

  const paidByGroup = page.getByRole("group", { name: "Paid by" });
  await paidByGroup.locator("label", { hasText: paidBy }).click();
  await expect(paidByGroup.getByRole("radio", { name: paidBy })).toBeChecked();

  const forWhomGroup = page.getByRole("group", { name: "For whom" });
  for (const name of ["Ada", "Bayo", "Chi"]) {
    const box = forWhomGroup.getByRole("checkbox", { name });
    if ((await box.isChecked()) !== forWhom.includes(name)) {
      await forWhomGroup.locator("label", { hasText: name }).click();
    }
  }

  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByTestId("expenses-list").getByText(description)).toBeVisible();
}

async function createLagosTripWithTwoExpenses(page: Page) {
  await createAndOpenLagosTrip(page);
  await addExpense(page, {
    description: "Dinner",
    amount: "9000",
    paidBy: "Ada",
    forWhom: ["Ada", "Bayo", "Chi"],
  });
  await addExpense(page, {
    description: "Taxi",
    amount: "3000",
    paidBy: "Bayo",
    forWhom: ["Ada", "Bayo"],
  });
}

test("[AC-1] home with no groups has no serious or critical accessibility violation", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "New group" })).toBeVisible();
  await expectNoSeriousViolations(page, "home (no groups)");
});

test("[AC-1] home with a group has no serious or critical accessibility violation", async ({
  page,
}) => {
  await createLagosTripWithTwoExpenses(page);
  await page.getByRole("link", { name: "All groups" }).click();
  await expect(page.getByTestId("continue-group")).toBeVisible();
  await expectNoSeriousViolations(page, "home (with a group)");
});

test("[AC-1] new group has no serious or critical accessibility violation", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "New group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New group" })).toBeVisible();
  await expectNoSeriousViolations(page, "new group");
});

test("[AC-1] a group with two expenses has no serious or critical accessibility violation", async ({
  page,
}) => {
  await createLagosTripWithTwoExpenses(page);
  await expect(page.getByTestId("expenses-list").getByText("Taxi")).toBeVisible();
  await expectNoSeriousViolations(page, "group with two expenses");
});

test("[AC-1] group settings has no serious or critical accessibility violation", async ({
  page,
}) => {
  await createLagosTripWithTwoExpenses(page);
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("link", { name: "Back to group" })).toBeVisible();
  await expectNoSeriousViolations(page, "group settings");
});

test("[AC-1] a person's page has no serious or critical accessibility violation", async ({
  page,
}) => {
  await createLagosTripWithTwoExpenses(page);
  await page.getByRole("region", { name: "Balances" }).getByRole("link", { name: "Bayo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Bayo" })).toBeVisible();
  await expectNoSeriousViolations(page, "person page");
});

/**
 * Presses Tab until one of the elements `target` matches has focus, and fails
 * if it is not reached within `maxPresses`. Keyboard only: it never clicks and
 * never calls `focus()`, so an element Tab cannot reach fails the test.
 */
async function tabTo(page: Page, target: Locator, maxPresses = 80) {
  for (let i = 0; i < maxPresses; i++) {
    await page.keyboard.press("Tab");
    const focused = await target.evaluateAll((els) =>
      els.some((el) => el === document.activeElement),
    );
    if (focused) return;
  }
  throw new Error(`Tab did not reach ${target} within ${maxPresses} presses`);
}

test('[AC-2] using only the keyboard, a person creates "Lagos trip" with Ada and Bayo, adds "Dinner" ₦9,000 paid by Ada for both, and sees Bayo owes Ada ₦4,500.00', async ({
  page,
}) => {
  await page.goto("/");

  await tabTo(page, page.getByRole("link", { name: "New group" }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "New group" })).toBeVisible();

  await tabTo(page, page.getByLabel("Group name"));
  await page.keyboard.type("Lagos trip");
  // NGN is the default currency; Tab passes through the currency group.
  await expect(page.getByRole("radio", { name: /NGN/ })).toBeChecked();
  await tabTo(page, page.getByLabel("Person 1"));
  await page.keyboard.type("Ada");
  await tabTo(page, page.getByLabel("Person 2"));
  await page.keyboard.type("Bayo");
  await tabTo(page, page.getByRole("button", { name: "Save group" }));
  await page.keyboard.press("Enter");

  await expect(page.getByRole("region", { name: "Your groups" })).toBeVisible();
  await tabTo(page, page.getByRole("link", { name: /Lagos trip/ }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Lagos trip" })).toBeVisible();

  await tabTo(page, page.getByLabel("Description"));
  await page.keyboard.type("Dinner");
  await tabTo(page, page.getByLabel("Amount", { exact: true }));
  await page.keyboard.type("9000");

  // Paid by defaults to the first person and For whom to everyone.
  await expect(
    page.getByRole("group", { name: "Paid by" }).getByRole("radio", { name: "Ada" }),
  ).toBeChecked();
  const forWhom = page.getByRole("group", { name: "For whom" });
  await expect(forWhom.getByRole("checkbox", { name: "Ada" })).toBeChecked();
  await expect(forWhom.getByRole("checkbox", { name: "Bayo" })).toBeChecked();

  await tabTo(page, page.getByRole("button", { name: "Add expense" }));
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("expenses-list").getByText("Dinner")).toBeVisible();

  await expect(page.getByRole("region", { name: "Balances" }).getByRole("listitem")).toHaveText([
    "Ada is owed ₦4,500.00",
    "Bayo owes ₦4,500.00",
  ]);
  await expect(
    page.getByRole("region", { name: "Settle up" }).getByTestId("settle-payment"),
  ).toHaveText(["Bayo pays Ada ₦4,500.00"]);
});
