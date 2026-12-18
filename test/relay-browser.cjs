const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "msedge" });
  const url = process.env.WL_URL || "http://127.0.0.1:4194/";
  const errors = [];
  const tab = async (width = 390) => {
    const p = await b.newPage({ viewport: { width, height: 880 } });
    p.setDefaultTimeout(18000);
    p.on("pageerror", (e) => errors.push(e.message));
    return p;
  };
  const click = (p, name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const check = async (p) =>
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      true,
    );
  try {
    const [co, m, d, staff] = await Promise.all([
      tab(1280),
      tab(),
      tab(),
      tab(),
    ]);
    await co.goto(url + "demo#relay");
    await co.getByText("Check volunteer capacity", { exact: true }).waitFor();
    await co.screenshot({ path: ".local/relay-wide.png" });
    const room = co.url();
    await Promise.all(
      [
        [m, "maya"],
        [d, "dev"],
        [staff, "staff"],
      ].map(([p, as]) => p.goto(room.replace("as=co", "as=" + as))),
    );
    await click(co, "Assign both to Park");
    const pickups = [
      [m, "Collect 40 blankets"],
      [d, "Collect 60 blankets"],
    ];
    await Promise.all(
      pickups.map(([p, name]) =>
        p.getByRole("button", { name, exact: true }).waitFor(),
      ),
    );
    await Promise.all(pickups.map(([p, name]) => click(p, name)));
    await Promise.all(
      pickups.map(async ([p, name]) => {
        await p.locator("iframe, [role=alert]").first().waitFor();
        if (await p.getByRole("button", { name, exact: true }).isVisible())
          await click(p, name);
        await p.locator("iframe").waitFor();
      }),
    );
    assert.match(
      await m.locator("iframe").getAttribute("src"),
      /daddr=28.55,77.2/,
    );
    await click(staff, "Record 40 from partner");
    await m.getByText("Accept new route").waitFor();
    await check(m);
    await m.screenshot({ path: ".local/relay-phone.png" });
    await click(m, "Accept new route");
    await m.getByLabel("Shelter code").waitFor();
    assert.match(
      await m.locator("iframe").getAttribute("src"),
      /daddr=28.57,77.22/,
    );
    await staff.locator(".rl-desk .wl-ticket strong").nth(1).waitFor();
    await check(staff);
    const codes = await staff
      .locator(".rl-desk .wl-ticket strong")
      .allTextContents();
    const frame = m.frameLocator("iframe").first();
    await frame
      .getByText(/Map data|Keyboard shortcuts|Terms/)
      .first()
      .waitFor({ timeout: 24000 });
    await m.locator("iframe").screenshot({ path: ".local/relay-google.png" });
    console.log("Embedded Google map loaded. Shared route changed.");
    for (const [p, i, n, q, site] of [
      [m, 1, "Maya", 40, "Station"],
      [d, 0, "Dev", 60, "Park"],
    ]) {
      if (i === 1) {
        const image = await staff
          .locator(".rl-desk .wl-ticket svg")
          .nth(i)
          .screenshot();
        // Simulated camera shows the actual second phone's rendered QR.
        await p.evaluate(async (base64) => {
          const image = new Image();
          image.src = "data:image/png;base64," + base64;
          await image.decode();
          navigator.mediaDevices.getUserMedia = async () => {
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = 420;
            const stream = canvas.captureStream(10),
              ctx = canvas.getContext("2d");
            const id = setInterval(() => {
              ctx.drawImage(image, 0, 0, 420, 420);
              if (!stream.active) clearInterval(id);
            }, 100);
            return stream;
          };
        }, image.toString("base64"));
        await click(p, "Scan QR code");
        await p.getByText(/Code scanned/).waitFor();
        assert.equal(await p.getByLabel("Shelter code").inputValue(), codes[i]);
        console.log("Camera decoder verified with actual QR pixels.");
      } else await p.getByLabel("Shelter code").fill(codes[i]);
      await click(p, "Verify arrival");
      await staff.getByLabel(site + " shelter count").fill(String(q));
      await click(staff, "Confirm " + n);
      await staff
        .getByText(q + " received", { exact: false })
        .first()
        .waitFor();
    }
    await co.getByText("Both shelters covered", { exact: true }).waitFor();
    await co.screenshot({ path: ".local/relay-impact.png" });
    await click(co, "Verify AWS activity");
    await co.getByText("Matches this screen").waitFor();
    await co.getByText(/Saved v.*100 team blankets received/).waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "Four players, concurrent pickup, reroute, two check-ins, two receipts and 100/100 confirmed.",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
