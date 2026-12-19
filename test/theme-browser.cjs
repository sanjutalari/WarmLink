// Exercise the actual packaged HTML and Lambda CSP without a member session.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");

(async () => {
  const { handler } = await import("../api/lambda.mjs");
  const base = process.env.WL_URL || "https://preview.invalid/";
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      window.policyViolations = [];
      document.addEventListener("securitypolicyviolation", (e) =>
        window.policyViolations.push(e.violatedDirective),
      );
    });
    if (!process.env.WL_URL) {
      await page.route(base + "**", async (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path === "/auth") return route.fulfill({ json: null });
        const response = await handler({
          rawPath: path,
          requestContext: { http: { method: "GET" } },
        });
        return route.fulfill({
          status: response.statusCode,
          headers: response.headers,
          body: Buffer.from(response.body, response.isBase64Encoded ? "base64" : "utf8"),
        });
      });
    }
    const button = (name) => page.getByRole("button", { name });
    const check = async (theme) => {
      await page.waitForFunction((t) => document.documentElement.dataset.theme === t, theme);
      await page.getByRole("button", { name: "Sign in", exact: true }).waitFor();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      assert.equal(await page.evaluate(() => localStorage.getItem("wltheme")), theme);
      assert.deepEqual(await page.evaluate(() => window.policyViolations), []);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    };
    const response = await page.goto(base);
    assert.equal(response.status(), 200);
    assert.match(response.headers()["content-security-policy"], /script-src/);
    const script = fs.readFileSync("dist/index.html", "utf8").match(/src="(\/assets\/index-[^"]+\.js)"/)[1];
    assert.equal(await page.locator('script[type="module"]').getAttribute("src"), script);
    await button("Switch to dark winter theme").click();
    await check("dark");
    await page.reload();
    await check("dark");
    await page.screenshot({ path: ".local/theme-mobile.png" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await button("Switch to light winter theme").click();
    await check("light");
    await page.reload();
    await check("light");
    await page.screenshot({ path: ".local/theme-desktop.png" });
    assert.deepEqual(errors, []);
    console.log("Theme, saved preference, CSP and release asset passed", script);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
