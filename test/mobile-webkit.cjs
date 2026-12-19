const assert = require("node:assert/strict");
const { webkit, devices } = require("playwright");
const base = process.env.WL_URL;
if (!base) throw Error("Set WL_URL to the hosted site root.");
(async () => {
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage({ ...devices["iPhone 13"] });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(15000);
    await page.goto(base);
    await page.getByRole("button", {name: "Sign in", exact: true}).waitFor();
    await page.getByRole("link", { name: "Install WarmLink on this device" }).click();
    await page.getByText("iPhone and iPad").waitFor();
    await page.getByLabel("Close settings").click();
    await page.getByRole("link", { name: "Judge walkthrough" }).click();
    await page.getByText("Run the shift").waitFor();
    await page.getByRole("link", {name: "Start the relay"}).click();
    await page.getByText("Check volunteer capacity").waitFor();
    assert.deepEqual(errors, []);
    console.log("WebKit mobile sign-in page, installation help, judge walkthrough and relay launch passed.");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
