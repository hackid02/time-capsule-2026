// Read-only: screenshot the mobile menu open (top and scrolled), light + dark
import puppeteer from "puppeteer-core";
const BASE = process.argv[2] || "https://time-capsule-2026.netlify.app";
const browser = await puppeteer.launch({ executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  for (const scheme of ["dark", "light"]) {
    const p = await browser.newPage();
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await p.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
    await p.goto(BASE, { waitUntil: "domcontentloaded" });
    await new Promise((r) => setTimeout(r, 5000));
    await p.click("#menuBtn"); await new Promise((r) => setTimeout(r, 600));
    await p.screenshot({ path: `scripts/shots/menu-${scheme}-top.png` });
    await p.click("#menuBtn");
    await p.evaluate(() => scrollTo(0, 1400)); await new Promise((r) => setTimeout(r, 600));
    await p.click("#menuBtn"); await new Promise((r) => setTimeout(r, 600));
    await p.screenshot({ path: `scripts/shots/menu-${scheme}-scrolled.png` });
    console.log(scheme, await p.evaluate(() => { const r = document.getElementById("menu").getBoundingClientRect(); return JSON.stringify({ top: r.top, h: r.height, w: r.width }); }));
    await p.close();
  }
} finally { await browser.close(); }
