const { chromium } = require("playwright");
const assert = require("node:assert/strict");
// The local server redirects / to a sample shift. Load the login document directly.
const base = process.env.WL_URL || "http://127.0.0.1:4198/index.html";
(async () => {
  for (const width of [1360, 360]) {
    // Edge disallows installation in private browsing. Use a fresh temporary profile.
    const browser = await chromium.launchPersistentContext("", {
      channel: "msedge",
      viewport: { width, height: 780 },
      isMobile: width < 500,
      hasTouch: width < 500,
    });
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.setDefaultTimeout(12000);
      await page.goto(base + "#install");
      const panel = page.getByRole("dialog");
      await panel.getByText("Get the app", { exact: true }).waitFor();
      await page.waitForFunction(() => document.activeElement.textContent.trim() === "Get the app");
      assert.match(await panel.innerText(), /Keep it blocked/);
      assert.ok(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
      assert.equal(await panel.locator('a[href*=".exe"]').count(), 0);
      await panel.getByLabel("Close settings").click();
      await page.waitForFunction(() => !location.hash);
      await page.getByRole("link", { name: "Install WarmLink on this device" }).click();
      await panel.getByText("Get the app", { exact: true }).waitFor();
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      const session = await page.context().newCDPSession(page);
      const manifest = await session.send("Page.getAppManifest");
      assert.deepEqual(manifest.errors.filter((e) => e.critical), []);
      assert.equal(JSON.parse(manifest.data).display, "standalone");
      const result = await session.send("Page.getInstallabilityErrors");
      assert.deepEqual(result.installabilityErrors, []);
      assert.deepEqual(errors, []);
      console.log(width + "px • install link, reopen, manifest and Edge installability passed");
      await page.close();
    } finally {
      await browser.close();
    }
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
