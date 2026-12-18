// Isolated browser profile. Does not read or change a user's browser settings.
const { chromium } = require("playwright");
const webpush = require("web-push");
const assert = require("node:assert/strict");
(async () => {
  const base = process.env.WL_URL || "http://127.0.0.1:4197/",
    origin = new URL(base).origin;
  const ctx = await chromium.launchPersistentContext("", {
    channel: "msedge",
    headless: true,
  });
  try {
    await ctx.grantPermissions(["notifications"], { origin });
    const observer = ctx.pages()[0] || (await ctx.newPage()),
      p = await ctx.newPage();
    const cdp = await ctx.newCDPSession(observer);
    let id;
    cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
      for (const r of registrations)
        if (r.scopeURL === origin + "/" && !r.isDeleted) id = r.registrationId;
    });
    await cdp.send("ServiceWorker.enable");
    await p.goto(base + "demo#admin");
    await p.evaluate(async () => {
      await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
    });
    const worker =
      ctx.serviceWorkers().find((x) => x.url() === origin + "/sw.js") ||
      (await ctx.waitForEvent("serviceworker", { timeout: 6000 }));
    const keys = webpush.generateVAPIDKeys();
    const sub = await p.evaluate(async (k) => {
      const r = await navigator.serviceWorker.ready;
      try {
        return await Promise.race([
          r.pushManager
            .subscribe({ userVisibleOnly: true, applicationServerKey: k })
            .then((r) => r.toJSON()),
          new Promise((resolve) => setTimeout(() => resolve(null), 10000)),
        ]);
      } catch {
        return null;
      }
    }, keys.publicKey);
    await p.close();
    assert.equal(
      ctx.pages().some((x) => x.url().startsWith(origin)),
      false,
    );
    console.log("All WarmLink tabs closed");
    let real = false;
    if (sub) {
      try {
        await webpush.sendNotification(sub, JSON.stringify({ kind: "route" }), {
          TTL: 120,
          timeout: 6500,
          vapidDetails: {
            ...keys,
            subject: "https://example.org/warmlink-test",
          },
        });
        real = true;
      } catch (e) {
        console.log("Test endpoint rejected", e.statusCode);
      }
    }
    if (!real) {
      assert.ok(id, "No registration found");
      await cdp.send("ServiceWorker.deliverPushMessage", {
        origin,
        registrationId: id,
        data: JSON.stringify({ kind: "route" }),
      });
    }
    for (let t = 0; t < 25; t++) {
      const items = await worker.evaluate(async () => {
        const ns = await self.registration.getNotifications();
        const items = ns.map((n) => ({ title: n.title, url: n.data.url }));
        ns.forEach((n) => n.close());
        return items;
      });
      if (
        items.some(
          (n) => n.title.includes("Route change") && n.url === "/#network",
        )
      ) {
        console.log(
          "Notification verified after tab closure via " +
            (real
              ? "real browser push service"
              : "browser-simulated push event"),
        );
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw Error("No matching notification displayed");
  } finally {
    await ctx.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
