const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");

(async () => {
  const browser = await chromium.launch({channel:"msedge",headless:true});
  const base = (process.env.WL_URL || "http://127.0.0.1:4188").replace(/\/$/,"");
  const errors = [];
  try {
    for (const width of [390,1440]) {
      const p = await browser.newPage({viewport:{width,height:width===390 ? 844 : 955}, serviceWorkers:"block"});
      p.setDefaultTimeout(13000);
      p.on("pageerror", e => errors.push(e.message));
      if (!process.env.WL_URL) {
        await p.route(base+"/", r => r.fulfill({contentType:"text/html",body:fs.readFileSync("dist/index.html")}));
      }
      if(width===390) await p.addInitScript(()=>window.WarmLinkPhone={postMessage(){}});
      const shot = async name => {
        await p.waitForTimeout(470);
        const value = await p.evaluate(()=>[
          getComputedStyle(document.body).backgroundColor,
          getComputedStyle(document.body,"::before").display,
          document.documentElement.scrollWidth,
          document.querySelectorAll(".wl-snow-canvas").length,
          document.querySelector('meta[name="theme-color"]').content,
        ]);
        await p.screenshot({path:".local/night-"+name+width+".png"});
        assert.deepEqual(value,["rgb(0, 0, 0)","none",width,0,"#000000"],name);
      };
      await p.goto(base+"/");
      await p.getByRole("button",{name:"Switch to dark winter theme"}).click();
      await p.getByText("Welcome back",{exact:true}).waitFor();
      await shot("sign");
      await p.reload();
      await p.getByRole("button",{name:"Settings and about"}).click();
      await shot("settings");
      await p.goto(base+"/demo#judges");
      await p.locator(".judges-cover").waitFor();
      await shot("judges");
      if(!process.env.WL_URL){
        await p.goto(base+"/demo");
        await p.getByRole("button",{name:"Review change"}).first().waitFor();
        await shot("home");
        await p.locator(".map").first().scrollIntoViewIfNeeded();
        await shot("route");
        for (const name of ["network","admin","relay"]) {
          await p.evaluate(h=>location.hash=h,name);
          await p.locator(".wl-mode-chip[aria-current]").first().waitFor();
          await p.waitForTimeout(850);
          await shot(name);
        }
      }
      await p.getByRole("button",{name:"Switch to light winter theme"}).first().click();
      await p.waitForTimeout(400);
      assert.equal(await p.evaluate(()=>document.documentElement.dataset.theme),"light");
      console.log("Black canvas, persisted theme, navigation and switch back passed at",width);
      await p.close();
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
