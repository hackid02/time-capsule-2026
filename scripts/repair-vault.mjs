// One-off repair for capsules whose AI label came back blank (fixed in lib/capsule.mjs on 8 Dec).
// Refills blank label fields from the person's own answers, rebuilds their tags, then rebuilds the
// Vault totals from every capsule. Prints field NAMES only, never answers or predictions.
//   node scripts/repair-vault.mjs           dry run, changes nothing
//   node scripts/repair-vault.mjs --apply   writes to production Blobs
import { execFileSync } from "node:child_process";
import { writeFileSync, rmSync } from "node:fs";
import { backfill } from "../netlify/lib/capsule.mjs";
import { emptyTotals, tally } from "../netlify/lib/vault.mjs";
import { tagsFrom } from "../netlify/functions/seal.mjs";

const APPLY = process.argv.includes("--apply");
const cli = (...args) => execFileSync("npx", ["netlify", ...args], { encoding: "utf8", shell: true, stdio: ["ignore", "pipe", "ignore"] });
const getJSON = (store, key) => JSON.parse(cli("blobs:get", store, key));
const setJSON = (store, key, value) => {
  const tmp = ".repair.tmp.json";
  writeFileSync(tmp, JSON.stringify(value));
  try { cli("blobs:set", store, key, "--input", tmp); } finally { rmSync(tmp, { force: true }); }
};

const keys = JSON.parse(cli("blobs:list", "capsules", "--json")).blobs.map((b) => b.key);
const all = keys.map((k) => getJSON("capsules", k)).sort((a, b) => a.no - b.no);
let fixed = 0;
for (const c of all) {
  const before = c.inventory;
  const after = backfill(before, c.answers.map((x) => ({ a: x.a })));
  const changed = Object.keys(after).filter((k) => JSON.stringify(after[k]) !== JSON.stringify(before[k]));
  console.log(`No. ${c.no} (${c.id}): ${changed.length ? `fills ${changed.join(", ")}` : "already fine"}`);
  if (!changed.length) continue;
  fixed++;
  c.inventory = after;
  c.tags = tagsFrom(after);
  c.repaired_at = new Date().toISOString();
  if (APPLY) setJSON("capsules", c.id, c);
}

const t = all.reduce((t, c) => tally(t, c.inventory), emptyTotals());
console.log(`Vault rebuilt from ${t.count} capsule(s): ${t.books_total} books, ${t.shipped_total} shipped, ${Object.keys(t.books).length} titles, ${Object.keys(t.lessons).length} lessons, topics ${Object.keys(t.prediction_topics).join("/")}`);
if (APPLY) { setJSON("meta", "vault/totals", t); console.log(`Applied: ${fixed} capsule(s) repaired, Vault totals written.`); }
else console.log("Dry run only. Nothing was written. Add --apply to write.");
