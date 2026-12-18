const { chromium } = require("playwright");
const root = process.env.WL_URL;
(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const p = await browser.newPage({ viewport: { width: 1370, height: 900 } });
    p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => console.log("Page error", e.message));
    p.on("response", (r) => {
      if (r.status() > 399) console.log(r.status(), new URL(r.url()).pathname);
    });
    console.log("home", (await p.goto(root)).status());
    await p.getByText("Welcome back").waitFor();
    await p.screenshot({ path: ".local/home.png" });
    await p.getByText("Create account").click();
    console.log("roles", await p.locator("option").allTextContents());
    console.log(
      "team",
      await p.evaluate(async () => (await fetch("/team")).status),
    );
    await p.getByText(/Explore the judges/).click();
    await p.getByText("Review change").waitFor();
    await p.screenshot({ path: ".local/live.png" });
    console.log("demo", await p.innerText("h1"));
  } finally {
    await browser.close();
  }
})();
