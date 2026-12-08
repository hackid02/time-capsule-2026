// Read-only visual check of a deployed site (never seals): node scripts/look.mjs <url>
import puppeteer from "puppeteer-core";
const BASE = process.argv[2];
const browser = await puppeteer.launch({ executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const errors = [];
try {
  for (const [name, vp, scheme] of [["desk-dark", { width: 1400, height: 1000 }, "dark"], ["phone-light", { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, "light"]]) {
    const p = await browser.newPage();
    p.on("console", (m) => m.type() === "error" && errors.push(`${name}: ${m.text()}`));
    p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
    await p.setViewport(vp);
    await p.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
    await p.goto(BASE, { waitUntil: "domcontentloaded" });
    await new Promise((r) => setTimeout(r, 6000));
    await p.screenshot({ path: `scripts/shots/live-${name}.png` });
    await p.evaluate(() => document.querySelector("#how").scrollIntoView());
    await new Promise((r) => setTimeout(r, 800));
    await p.screenshot({ path: `scripts/shots/live-${name}-how.png` });
    console.log(name, "overflow", await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
    await p.close();
  }
} finally { await browser.close(); console.log(errors.length ? errors.join("\n") : "No console errors"); }
