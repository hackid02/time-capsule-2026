// Read-only load test: nothing is written.
const B = "https://time-capsule-2026.netlify.app";
const paths = ["/", "/api/stats", "/vault.json", "/c/doesnotexist.json", "/llms.txt", "/js/app.js"];
for (const p of paths) {
  const N = 60, t = [];
  const r = await Promise.all(Array.from({ length: N }, async () => { const s = Date.now(); const x = await fetch(B + p); await x.arrayBuffer(); t.push(Date.now() - s); return x.status; }));
  t.sort((a, b) => a - b);
  const c = {}; r.forEach((s) => (c[s] = (c[s] || 0) + 1));
  console.log(p.padEnd(22), JSON.stringify(c), "p50", t[N / 2 | 0] + "ms", "p95", t[Math.floor(N * .95)] + "ms");
}
