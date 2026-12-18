const assert = require("node:assert/strict"),
  { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ channel: "msedge" });
  try {
    const p = await b.newPage({ viewport: { width: 1360, height: 970 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const url = process.env.WL_URL || "http://127.0.0.1:4197/";
    await p.goto(url + "demo#admin");
    await p.getByText("Admin centre", { exact: true }).waitFor();
    await p.screenshot({ path: ".local/admin.png" });
    await p.getByRole("button", { name: "Ask guide" }).click();
    await p.getByRole("button", { name: "Agent actions", exact: true }).click();
    await p
      .locator(".guide-copy")
      .getByText(/Proposed moving 40/)
      .waitFor();
    await p.getByLabel("Activity type").selectOption("guide");
    assert.equal(await p.locator("#guide-journal article").count(), 1);
    await p.setViewportSize({ width: 375, height: 820 });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await p.screenshot({ path: ".local/admin-mobile.png" });
    if (url.startsWith("https:")) {
      const sw = await p.evaluate(async () => {
        const reg = await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
        return reg.active.state;
      });
      console.log("Push worker", sw);
      const status = await p.evaluate(
        async () =>
          (
            await fetch("/control", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ type: "overview" }),
            })
          ).status,
      );
      assert.equal(status, 401);
    }
    assert.deepEqual(errors, []);
    console.log(
      "Teacher preview, admin Guide, filters and mobile layout passed.",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
