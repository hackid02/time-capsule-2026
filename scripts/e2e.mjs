// End-to-end check against a running site: node scripts/e2e.mjs [baseUrl]
// Answers the interview, seals, opens the capsule as a stranger, asks the Vault, takes screenshots.
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const BASE = process.argv[2] || "http://localhost:8889";
const OUT = "scripts/shots";
mkdirSync(OUT, { recursive: true });
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: true,
  args: process.argv.includes("--no-gl") ? ["--disable-webgl", "--disable-3d-apis", "--no-first-run"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-first-run"],
});
const errors = [];
const watch = (page, tag) => {
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${tag} console: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`${tag} pageerror: ${e.message}`));
  page.on("requestfailed", (r) => errors.push(`${tag} failed: ${r.url()} ${r.failure()?.errorText}`));
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  const page = await browser.newPage();
  watch(page, "desktop");
  await page.setViewport({ width: 1400, height: 1000 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
  await page.goto(BASE, { waitUntil: "load", timeout: 60000 });
  await wait(1500);
  await page.screenshot({ path: `${OUT}/1-home-dark.png` });

  const answers = [
    "A garden bench for my mum, and a small podcast with a friend",
    "Eleven books. A cookbook I used every Sunday stuck with me most",
    "Say no faster. Most things I said yes to out of guilt",
    "My sister and my old manager",
    "I will have moved to Lisbon and started learning Portuguese",
  ];
  for (const a of answers) {
    await page.click("#ivA");
    await page.type("#ivA", a, { delay: 2 });
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => !document.querySelector("#ivNext").classList.contains("busy"), { timeout: 120000 });
    await wait(400);
  }
  await page.waitForSelector("#donePane:not([hidden])");
  await page.type("#nameIn", "Ada");
  await wait(600);
  await page.screenshot({ path: `${OUT}/2-answered.png` });
  await page.click("#sealBtn");
  await page.waitForFunction(() => location.pathname.startsWith("/c/"), { timeout: 120000 });
  await wait(2500);
  const url = page.url();
  await page.screenshot({ path: `${OUT}/3-sealed-dark.png` });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
  await wait(1200);
  await page.screenshot({ path: `${OUT}/4-sealed-light.png` });

  // stranger opens the link
  const ctx = await browser.createBrowserContext();
  const p2 = await ctx.newPage();
  watch(p2, "stranger");
  await p2.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p2.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
  await p2.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await wait(4000);
  await wait(1500);
  await p2.screenshot({ path: `${OUT}/5-stranger-mobile.png` });
  const viewTitle = await p2.$eval("#viewTitle", (e) => e.textContent);
  const overflow = await p2.evaluate(() => document.documentElement.scrollWidth - innerWidth);

  // vault
  await page.goto(BASE + "/#vault", { waitUntil: "load", timeout: 60000 });
  await page.click(".chip");
  await page.waitForFunction(() => !document.querySelector("#answer").classList.contains("loading"));
  const vaultAnswer = await page.$eval("#answer", (e) => e.textContent);
  await page.evaluate(() => document.querySelector("#vault").scrollIntoView());
  await wait(500);
  await page.screenshot({ path: `${OUT}/6-vault-light.png` });

  const json = await (await fetch(url + ".json")).json();
  console.log(JSON.stringify({ url, viewTitle, mobileOverflowPx: overflow, vaultAnswer, agentStatus: json.status, agentPrediction: json.prediction }, null, 2));
} catch (e) {
  const pages = await browser.pages();
  for (const [i, pg] of pages.entries()) { try { await pg.screenshot({ path: `${OUT}/fail-${i}.png` }); } catch {} }
  console.log("FAILED:", e.message.split(String.fromCharCode(10))[0]);
} finally {
  await browser.close();
  console.log(errors.length ? "ERRORS:\n" + errors.join("\n") : "No console errors");
}
