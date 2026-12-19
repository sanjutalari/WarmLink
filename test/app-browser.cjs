const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const base = process.env.WL_URL || "http://127.0.0.1:4198/";
(async () => {
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const p = await ctx.newPage(),
      errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(9000);
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    const fit = async () =>
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        p.url(),
      );
    for (const [url, kind] of [
      ["manifest.webmanifest", "application/manifest+json"],
      [".well-known/assetlinks.json", "application/json"],
    ]) {
      const response = await ctx.request.get(base + url);
      assert.equal(response.status(), 200);
      assert.ok(response.headers()["content-type"].includes(kind));
      const json = await response.json();
      if (url.includes("assetlinks"))
        assert.equal(json[0].target.package_name, "org.warmlink.relief");
      else assert.equal(json.start_url, "/");
    }
    await p.goto(base + "demo#judges");
    await p.getByText("Run the shift").waitFor();
    await fit();
    await p.screenshot({ path: ".local/judge-app.png" });
    await click("Settings and about");
    await p.getByRole("switch", { name: "Dark theme" }).click();
    await p.getByRole("switch", { name: "Snow animation" }).click();
    await p.waitForFunction(
      () =>
        document.documentElement.dataset.theme === "dark" &&
        !document.querySelector(".wl-snow-canvas"),
    );
    await p.screenshot({ path: ".local/prefs-app.png" });
    await click("Close settings");
    await p.reload();
    await p.getByText("Run the shift").waitFor();
    assert.equal(
      await p.evaluate(() => document.documentElement.dataset.theme),
      "dark",
    );
    assert.equal(await p.locator(".wl-snow-canvas").count(), 0);
    await p.waitForFunction(() => !!navigator.serviceWorker.controller);
    await ctx.setOffline(true);
    await p.reload();
    await p.getByText("Connection lost").waitFor();
    await ctx.setOffline(false);
    await p.reload();
    await p.getByText("Run the shift").waitFor();
    await p.getByRole("link", { name: "Start the relay" }).click();
    await p.getByText("Check volunteer capacity").waitFor();
    await fit();
    await p.setViewportSize({ width: 1360, height: 920 });
    await p.goto(base + "demo#judges");
    await p.waitForTimeout(600);
    await p.screenshot({ path: ".local/judge-large.png" });
    await fit();
    assert.deepEqual(errors, []);
    console.log(
      "App association, install manifest, judge page, preferences, offline recovery and relay passed.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
