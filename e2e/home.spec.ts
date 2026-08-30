import { expect, test } from "@playwright/test";

test.describe("home page", () => {
  test("renders the landing screen with the lobby form", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Blast Deck" })).toBeVisible();
    await expect(page.getByLabel("Your name")).toBeVisible();
    await expect(page.getByLabel("Join code")).toBeVisible();
    await expect(page.getByRole("button", { name: "Create game" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Join game" })).toBeVisible();
  });

  test("prefills and normalises the join code from an invite link", async ({ page }) => {
    await page.goto("/?code=k7pq-2x");
    await expect(page.getByLabel("Join code")).toHaveValue("K7PQ2X");
  });

  test("asks for a code when joining without one", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Your name").fill("Ada");
    await page.getByRole("button", { name: "Join game" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /./ })).toContainText("join code");
  });

  test("has no horizontal overflow on small viewports", async ({ page }) => {
    await page.goto("/");
    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflows).toBe(false);
  });
});
