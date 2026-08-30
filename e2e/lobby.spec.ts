import { expect, test, type Page } from "@playwright/test";

/**
 * Lobby flow: create → share code → second player joins → host starts.
 * Needs a reachable DATABASE_URL (the dev server talks to Postgres), so it is
 * skipped unless E2E_DB=1 is set.
 */
test.describe("lobby", () => {
  test.skip(!process.env["E2E_DB"], "set E2E_DB=1 with a migrated database to run");

  async function createGame(page: Page, name: string): Promise<string> {
    await page.goto("/");
    await page.getByLabel("Your name").fill(name);
    await page.getByRole("button", { name: "Create game" }).click();
    await expect(page).toHaveURL(/\/game\/[A-Z2-9]{6}$/);
    const code = await page.getByLabel("Join code").innerText();
    return code.trim();
  }

  test("host creates a table and a guest joins by code", async ({ browser }) => {
    const hostContext = await browser.newContext();
    const guestContext = await browser.newContext();
    const host = await hostContext.newPage();
    const guest = await guestContext.newPage();

    const code = await createGame(host, "Ada");
    await expect(host.getByRole("button", { name: "Start game" })).toBeDisabled();

    await guest.goto("/");
    await guest.getByLabel("Your name").fill("Bo");
    await guest.getByLabel("Join code").fill(code.toLowerCase());
    await guest.getByRole("button", { name: "Join game" }).click();
    await expect(guest).toHaveURL(new RegExp(`/game/${code}$`));
    await expect(guest.getByText("Ada")).toBeVisible();
    await expect(guest.getByText("Bo (you)")).toBeVisible();

    await expect(host.getByText("Bo")).toBeVisible({ timeout: 10_000 });
    await expect(host.getByRole("button", { name: "Start game" })).toBeEnabled();
    await host.getByRole("button", { name: "Start game" }).click();
    await expect(host.getByText(/turn|In progress/)).toBeVisible();

    await hostContext.close();
    await guestContext.close();
  });

  test("an invite link pre-fills the code for a new visitor", async ({ page }) => {
    await page.goto("/game/K7PQ2X");
    await expect(page).toHaveURL(/\/\?code=K7PQ2X$/);
    await expect(page.getByLabel("Join code")).toHaveValue("K7PQ2X");
  });

  test("rejects an unknown code with a message", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Your name").fill("Cy");
    await page.getByLabel("Join code").fill("ZZZZZZ");
    await page.getByRole("button", { name: "Join game" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /./ })).toContainText(
      "No game with code",
    );
  });
});
