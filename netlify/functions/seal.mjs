import { buildInventory, newId, OPENS_AT, publicView, sealingOpen, TOPICS } from "../lib/capsule.mjs";
import { addToVault } from "../lib/vault.mjs";
import { allow } from "../lib/limits.mjs";
import { capsules, meta, body, bad, json, clean } from "../lib/store.mjs";

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// The four visible tags are rebuilt on the server from the inventory, so nothing the browser
// sends ends up on a public page without going through the same checks.
export function tagsFrom(inv) {
  const t = [];
  if (inv.shipped[0]) t.push({ label: "SHIPPED", value: inv.shipped[0] });
  if (inv.books_count || inv.book_titles[0]) t.push({ label: "READ", value: inv.book_titles[0] || plural(inv.books_count, "book", "books") });
  if (inv.lesson) t.push({ label: "LEARNED", value: inv.lesson.toLowerCase() });
  if (inv.people_note || inv.people_count) t.push({ label: "MATTERED", value: inv.people_note || plural(inv.people_count, "person", "people") });
  return t;
}

// Names: drop any HTML tags first ("<b>Kai</b>" -> "Kai"), turn curly apostrophes into straight
// ones (iPhone keyboards type ’), then keep letters, marks, spaces, ' - and .
export const cleanName = (s) =>
  clean(String(s ?? "").replace(/<[^>]*>/g, "").replace(/[’‘`]/g, "'"), 40)
    .replace(/[^\p{L}\p{M} '.\-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 24).trim();

// POST { answers: [{ a } x5], name?, key? } -> public capsule view
// `key` is made once per interview in the browser. Sending the same key again (a retry after a
// timeout, or a second tab with the same draft) returns the capsule that was already sealed.
export default async (req, context) => {
  if (req.method !== "POST") return bad("Use POST", 405);
  if (!sealingOpen()) return bad("Sealing closed on 31 December 2026. Capsules open on 7 December 2027.", 410);
  let data;
  try { data = await body(req); } catch { return bad("Couldn't read that request."); }
  const answers = Array.isArray(data.answers) ? data.answers.map((x) => ({ a: typeof x?.a === "string" ? clean(x.a, 500) : "" })) : [];
  if (answers.length !== TOPICS.length) return bad("A capsule needs all five answers.");
  if (answers.every((x) => !x.a)) return bad("Your capsule is empty. Answer at least one question.");
  const name = cleanName(data.name);
  const key = /^[a-z0-9]{12,40}$/.test(data.key || "") ? `sealkeys/${data.key}` : null;

  if (key) {
    const prev = await meta().get(key, { type: "json" });
    if (prev?.id) {
      const c = await capsules().get(prev.id, { type: "json" });
      if (c) return json({ ...publicView(c), mode: c.mode, repeat: true });
      return bad("This capsule is still being sealed. Try again in a moment.", 409);
    }
  }
  if (!(await allow(req, context, "seal"))) {
    return json({ error: "A lot of capsules were sealed from this network today. Please try again tomorrow." }, { status: 429 });
  }

  const id = newId();
  // Claim the key first, so two requests with the same key can't both seal.
  if (key) {
    const claimed = await meta().setJSON(key, { id, at: new Date().toISOString() }, { onlyIfNew: true });
    if (!claimed.modified) return bad("This capsule is already being sealed. Reload the page in a moment.", 409);
  }
  const { inv, mode } = await buildInventory(answers);
  const no = await addToVault(inv);
  const capsule = {
    id,
    no,
    name,
    sealedAt: new Date().toISOString(),
    opensAt: OPENS_AT,
    answers: answers.map((x, i) => ({ topic: TOPICS[i].key, a: x.a })),
    inventory: inv,
    tags: tagsFrom(inv),
    mode,
  };
  // Blobs writes rarely fail; one retry so a capsule is never counted in the Vault without existing.
  await capsules().setJSON(id, capsule).catch(() => capsules().setJSON(id, capsule));
  return json({ ...publicView(capsule), mode }, { status: 201 });
};

export const config = { path: "/api/seal" };
