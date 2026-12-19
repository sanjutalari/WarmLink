const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const url = process.env.WL_URL || "http://127.0.0.1:4193/";
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const problems = [];
  try {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      permissions: ["geolocation"],
      geolocation: { longitude: 77.201, latitude: 28.551 },
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(13000);
    page.on("pageerror", (e) => problems.push(e.message));
    const click = async (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    const fits = async () =>
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
    await page.goto(url + "demo");
    await page.getByText("Redirect 40 blankets", { exact: true }).waitFor();
    await click("Ask guide");
    await page.getByText("Mobile Guide · Ready").waitFor();
    assert.equal(await page.getByText("Enable conversational AI").count(),0);
    await page.getByLabel("Ask WarmLink guide").fill("What changed?");
    await click("Ask question");
    await page.getByText("Latest recorded change").waitFor();
    await fits();
    await page.screenshot({ path: ".local/guide-mobile.png" });
    await click("Compare routes");
    await page.getByText("Review route change", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await page.goto(page.url().split("#")[0] + "#network");
    await page.getByLabel("Demo role").waitFor();
    await click("Review stock");
    assert.equal(
      await page.evaluate(() => document.activeElement.id),
      "guide-stock-0",
    );
    const role = async (r) => {
      await page.getByLabel("Demo role").selectOption(r);
      await page.locator(".guide-title").waitFor();
      await fits();
    };
    await role("maya");
    await click("Claim pickup");
    await page.locator(".wl-ticket").waitFor();
    const streetMap = page.locator(".wl-dispatch-map");
    const mapToggle = page.getByRole("button", { name: /^(Show|Hide) map$/ });
    assert.equal(await streetMap.count(), 0);
    assert.equal(await mapToggle.count(), 0);
    await page.getByRole("link", { name: "Preview in Google Maps" }).waitFor();
    await click("Ask guide");
    await click("Navigation");
    await click("Find my stop");
    await page.getByText("Road directions in Google Maps").click();
    const drive = page.locator('.wl-roads a[href*="travelmode=driving"]');
    assert.equal(
      new URL(await drive.getAttribute("href")).searchParams.get("destination"),
      "28.56,77.21",
    );
    const removed = /Navigate in map|Start GPS|Use while stopped|OpenStreetMap|km straight line/;
    assert.doesNotMatch(await page.locator("body").innerText(), removed);
    await fits();
    await click("Show Google Maps here");
    const preview = page.locator(".wl-google iframe");
    assert.match(await preview.getAttribute("src"), /q=28.56,77.21/);
    await click("Use current GPS in Google Maps");
    await page.getByLabel("Google route mode").waitFor();
    assert.match(
      await preview.getAttribute("src"),
      /saddr=28.551,77.201&daddr=28.56,77.21/,
    );
    await page.getByLabel("Google route mode").selectOption("w");
    assert.match(await preview.getAttribute("src"), /dirflg=w/);
    await click("Follow GPS in Google Maps");
    await ctx.setGeolocation({ longitude: 77.205, latitude: 28.553 });
    await page.waitForFunction(
      () =>
        document
          .querySelector(".wl-google iframe")
          ?.src.includes("saddr=28.553,77.205"),
      null,
      { timeout: 19000 },
    );
    await click("Stop live route");
    assert.doesNotMatch(await page.locator("body").innerText(), removed);
    console.log("Live Google route followed a simulated GPS change.");
    await fits();
    await click("Hide Google Maps");
    assert.equal(await preview.count(), 0);
    await click("Show Google Maps here");
    assert.match(await preview.getAttribute("src"), /q=28.56,77.21/);
    await click("Hide Google Maps");
    await role("lead");
    await click("View delivery");
    await page.getByLabel("Physical count").waitFor();
    const count = page.getByLabel("Physical count");
    await count.fill("21");
    await page.getByText(/4 short compared with the reservation/).waitFor();
    assert.equal(await count.evaluate((input) => input.validity.valid), false);
    await count.fill("25");
    assert.equal(await count.evaluate((input) => input.validity.valid), true);
    await role("s0");
    await click("Review need");
    await role("donor");
    await click("Find supplies");
    await role("co");
    await click("Show map");
    await page.locator(".leaflet-marker-icon").first().waitFor();
    assert.equal(await page.locator(".leaflet-marker-icon").count(), 4);
    await click("Hide map");
    await page.setViewportSize({ width: 1440, height: 920 });
    await page.evaluate(() => scrollTo(0, 0));
    await click("Ask guide");
    await click("Stock");
    await fits();
    await page.screenshot({ path: ".local/guide-wide.png" });
    assert.deepEqual(problems, []);
    console.log(
      "Guide passed on mobile and desktop. Checked stock, change review, role switching, pickup, map URL and simulated GPS.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
