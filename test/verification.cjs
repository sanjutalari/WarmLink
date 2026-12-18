const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "msedge" });
  try {
    const page = await b.newPage({ viewport: { width: 375, height: 830 } });
    const url = process.env.WL_URL;
    if (!url) throw Error("Set WL_URL to the hosted test URL.");
    const actions = [];
    // Never submit a test signup to a real email service.
    await page.route("**/auth", async (route) => {
      const a = route.request().postDataJSON();
      if (a.type === "me") return route.continue();
      actions.push(a.type);
      return route.fulfill({ status: 200, json: { ok: true } });
    });
    await page.goto(url);
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    await click("Create account");
    await page.locator("input[type=email]").fill("speaker@gmial.com");
    await page.locator("input[type=password]").fill("Sample-Only-2026!");
    await click("Create account");
    assert.equal(actions.length, 0);
    await click("Use speaker@gmail.com");
    await click("Create account");
    await click("Resend code");
    await page
      .getByText(/Check|If verification is pending/)
      .last()
      .waitFor();
    assert.deepEqual(actions, ["signup", "resend"]);
    await click("Back to sign in");
    await click("Verify email or resend code");
    await page.getByLabel("Verification code").waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    console.log(
      "Live sign-up UI blocked a typo and exposed correction, verification and resend. Email calls intercepted.",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
