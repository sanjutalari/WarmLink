const { chromium } = require(process.env.WARMLINK_PLAYWRIGHT || "playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "msedge", headless: true });
  const p = await b.newPage({ viewport: { width: 390, height: 850 } });
  const err = [];
  const watch = (q) => {
    q.setDefaultTimeout(12000);
    q.on("pageerror", (e) => err.push(e.message));
  };
  watch(p);
  const click = (name, q = p) =>
    q
      .getByRole("button", { name, exact: typeof name === "string" })
      .first()
      .click();
  try {
    await p.goto((process.env.WL_URL || "http://127.0.0.1:4188/") + "demo");
    await p.getByRole("button", { name: "Review change" }).first().waitFor();
    const shift = p.url();
    const documentStart = await p.evaluate(() => performance.timeOrigin);
    const modes = p.getByRole("navigation", { name: "Workspace mode" });
    await modes.getByRole("link", { name: "Dispatch network" }).click();
    await p.locator(".wl-network").first().waitFor();
    assert.equal(p.url(), shift + "#network");
    await p.goBack();
    await p.getByRole("button", { name: "Review change" }).first().waitFor();
    assert.equal(p.url(), shift);
    assert.equal(await p.evaluate(() => performance.timeOrigin), documentStart);
    console.log("Dispatch and Back kept the same shift and document");
    await click("Review change");
    await click("Send to volunteer");
    await click("Review proposal");
    await click(/Continue as Maya/);
    await click("Review proposal");
    await click("Accept route");
    for (const [i, n] of ["AIIMS", "Safdarjung", "Green Park"].entries()) {
      await click("Mark arrival at " + "ABC"[i]);
      await click("Continue as " + n + " staff");
      await click("Confirm receipt");
      await click("Save receipt");
      if (i < 2) await click(/Continue as Maya/);
    }
    await click("Switch role");
    await click("Coordinator");
    await p.getByText("100", { exact: true }).first().waitFor();
    console.log("Three receipts on mobile");
    await click("Demo shift");
    await click(/Competing claims/);
    await p
      .getByText("Waiting for a volunteer", { exact: false })
      .first()
      .waitFor({ state: "attached", timeout: 2000 })
      .catch(() => {});
    await click("Switch role");
    await click("Maya · Volunteer");
    const q = await b.newPage();
    watch(q);
    await q.goto(p.url());
    await click("Switch role", q);
    await click("Dev · Volunteer", q);
    await Promise.all([click("Claim pickup"), click("Claim pickup", q)]);
    await Promise.all([click("Confirm claim"), click("Confirm claim", q)]);
    await p.waitForTimeout(800);
    const pages = await Promise.all([p.innerText("body"), q.innerText("body")]);
    assert.equal(pages.filter((t) => t.includes("Pickup code")).length, 1);
    assert.equal(pages.filter((t) => t.includes("Already taken")).length, 1);
    assert.deepEqual(err, []);
    console.log("Two browser contexts with one winner and one conflict.");
  } catch (e) {
    console.error(err, await p.innerText("body"), e);
    process.exitCode = 1;
  } finally {
    await b.close();
  }
})();
