// Renders public/og.png (1200x630 link preview) from a temporary page using the real capsule.
import puppeteer from "puppeteer-core";
import { writeFileSync, rmSync } from "node:fs";
const BASE = process.argv[2] || "http://localhost:8889";
writeFileSync("public/og-src.html", `<!doctype html><html data-theme="dark"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="/styles.css">
<script type="importmap">{"imports":{"three":"/vendor/three.module.min.js"}}</script>
<style>body{margin:0;padding:0!important;width:1200px;height:630px;overflow:hidden}
.og{position:relative;width:1200px;height:630px;display:grid;grid-template-columns:520px 1fr;align-items:center;padding:0 0 0 72px;box-sizing:border-box}
.og h1{font-size:92px;margin:18px 0 18px;text-align:left}.og p{margin:0;color:var(--fg-2);font-size:24px;max-width:22ch}
.og .scene{height:560px;min-height:0}.og .k{font:500 16px var(--f-mono);letter-spacing:.14em;color:var(--glow);text-transform:uppercase}
.og .wm{position:absolute;left:72px;top:56px}.og .url{position:absolute;left:72px;bottom:52px;font:500 16px var(--f-mono);color:var(--fg-3)}</style></head>
<body><div class="og"><a class="brand wm"><span class="mark"><svg viewBox="0 0 24 24" fill="none"><rect x="2.5" y="7" width="19" height="10" rx="5" stroke="currentColor" stroke-width="1.5"/><path d="M7.5 7.2v9.6M16.5 7.2v9.6" stroke="currentColor" stroke-width="1.5"/><rect x="11" y="6" width="2" height="12" rx="1" fill="var(--glow)"/></svg></span><span class="wordmark">Time Capsule<small>2026</small></span></a>
<div><span class="k">Opens 7 December 2027</span><h1>Seal your 2026.</h1><p>Five questions about your year, sealed in glass for 365 days.</p></div>
<div class="scene" id="scene"><div class="floor"></div></div><span class="url">time-capsule-2026.netlify.app</span></div>
<script type="module">import {createScene} from "/js/scene.js"; await document.fonts.ready; const s=createScene(document.getElementById("scene"));
[["SHIPPED","a garden bench"],["READ","11 books"],["LEARNED","say no faster"],["MATTERED","my sister"],["2027","sealed ▮▮▮"]].forEach(([l,v])=>s.addTag(l,v,{instant:true}));
setTimeout(()=>document.body.dataset.ready=1,2500);</script></body></html>`);
const browser = await puppeteer.launch({ executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630 });
  await page.goto(BASE + "/og-src.html", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("body[data-ready]", { timeout: 120000 });
  await page.screenshot({ path: "public/og.png" });
  console.log("wrote public/og.png");
} finally { await browser.close(); rmSync("public/og-src.html"); }
