// Proves conditional writes are atomic on real Netlify Blobs (separate "selftest" store).
import { readFileSync } from "node:fs";
const B = "https://time-capsule-2026.netlify.app", K = readFileSync(".selftest-key", "utf8").trim();
const run = "r" + Date.now(), N = Number(process.argv[2] || 40);
const h = { "x-selftest-key": K };
const t0 = Date.now();
const res = await Promise.all(Array.from({ length: N }, () => fetch(`${B}/api/selftest?run=${run}`, { method: "POST", headers: h }).then(async (r) => ({ s: r.status, b: await r.text() }))));
const got = res.filter((r) => r.s === 200).map((r) => JSON.parse(r.b).got);
const final = await (await fetch(`${B}/api/selftest?run=${run}`, { headers: h })).json();
console.log(JSON.stringify({ requests: N, ok: got.length, statuses: [...new Set(res.map((r) => r.s))], finalCount: final.n, uniqueNumbersHandedOut: new Set(got).size, lostUpdates: N - final.n, seconds: (Date.now() - t0) / 1000, failBodies: res.filter((r) => r.s !== 200).map((r) => r.b.slice(0, 80)).slice(0, 3) }, null, 2));
