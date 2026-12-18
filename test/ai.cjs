const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ channel: "msedge" });
  try {
    const page = await b.newPage();
    page.setDefaultTimeout(20000);
    page.on("console", (m) => {
      if (["warning", "error"].includes(m.type()))
        console.log(m.text().slice(0, 180));
    });
    page.on("pageerror", (e) => console.log(e.message.slice(0, 150)));
    page.on("requestfailed", (r) =>
      console.log(r.url().split("?")[0].slice(0, 120), r.failure().errorText),
    );
    page.on("response", (r) => {
      if (r.url().includes(".onnx") || r.status() >= 400)
        console.log(r.status(), r.url().split("?")[0].slice(0, 120));
    });
    await page.goto(
      (process.env.WL_URL || "http://127.0.0.1:4197/") + "demo#relay",
    );
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    await click("Ask guide");
    await click("Enable conversational AI");
    await page
      .getByText(/AI on · Turn off|Model unavailable here/)
      .first()
      .waitFor({ timeout: 230000 });
    if (await page.getByText(/Model unavailable here/).count())
      throw Error("Model load failed");
    await page
      .getByLabel("Ask WarmLink guide")
      .fill("How many blankets can Maya carry?");
    await click("Ask question");
    await page.locator(".chat-reply").waitFor({ timeout: 150000 });
    console.log(
      "On-device answer",
      await page.locator(".chat-reply").innerText(),
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
