import { type Browser, expect, test } from "@playwright/test";

/**
 * The game board, driven through a real game: two players sit down, the host
 * starts, and the board renders from the server's PlayerView.
 * Needs a reachable DATABASE_URL, so it is skipped unless E2E_DB=1 is set.
 */
test.describe("game board", () => {
  test.skip(!process.env["E2E_DB"], "set E2E_DB=1 with a migrated database to run");

  /** Seat two players and start the game. Returns the host's page. */
  async function startGame(browser: Browser) {
    const hostContext = await browser.newContext();
    const guestContext = await browser.newContext();
    const host = await hostContext.newPage();
    const guest = await guestContext.newPage();

    await host.goto("/");
    await host.getByLabel("Your name").fill("Ada");
    await host.getByRole("button", { name: "Create game" }).click();
    await expect(host).toHaveURL(/\/game\/[A-Z2-9]{6}$/);
    const code = (await host.getByLabel("Join code").innerText()).trim();

    await guest.goto("/");
    await guest.getByLabel("Your name").fill("Bo");
    await guest.getByLabel("Join code").fill(code);
    await guest.getByRole("button", { name: "Join game" }).click();
    await expect(guest).toHaveURL(new RegExp(`/game/${code}$`));

    await expect(host.getByRole("button", { name: "Start game" })).toBeEnabled();
    await host.getByRole("button", { name: "Start game" }).click();
    await expect(host.getByRole("heading", { level: 1 })).toHaveText(/turn/i);

    return { host, guest, close: () => Promise.all([hostContext.close(), guestContext.close()]) };
  }

  test("deals a hand and shows the table", async ({ browser }) => {
    const { host, close } = await startGame(browser);

    await expect(host.getByRole("list", { name: "Players" })).toBeVisible();
    await expect(host.getByLabel("Table")).toBeVisible();
    // The starting hand is dealt face up to its owner, one button per card.
    const cards = host.getByRole("region", { name: "Your hand" }).getByRole("button");
    expect(await cards.count()).toBeGreaterThan(0);

    await close();
  });

  test("opens the card reference and closes it again", async ({ browser }) => {
    const { host, close } = await startGame(browser);

    await host.getByRole("button", { name: "Card reference" }).click();
    const sheet = host.getByRole("dialog", { name: "Card reference" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "Creatures" })).toBeVisible();
    await expect(sheet.getByText("No effect alone.", { exact: false })).toBeVisible();
    await expect(sheet.getByText("Ember Fox", { exact: true }).first()).toBeVisible();

    await host.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

    await close();
  });

  test("shows the history of what has happened", async ({ browser }) => {
    const { host, close } = await startGame(browser);

    await host.getByRole("button", { name: "History" }).click();
    const sheet = host.getByRole("dialog", { name: "History" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText(/goes first|go first/)).toBeVisible();

    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(sheet).toBeHidden();

    await close();
  });

  test("has no horizontal overflow on a phone", async ({ browser }) => {
    const { host, close } = await startGame(browser);

    await host.setViewportSize({ width: 320, height: 640 });
    const overflows = await host.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflows).toBe(false);

    await close();
  });
});
