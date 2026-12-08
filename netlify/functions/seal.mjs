import { buildInventory, newId, OPENS_AT, publicView, TOPICS } from "../lib/capsule.mjs";
import { addToVault } from "../lib/vault.mjs";
import { allow } from "../lib/limits.mjs";
import { capsules, body, bad, json, clean } from "../lib/store.mjs";

// The four visible tags are rebuilt on the server from the inventory, so nothing the browser
// sends ends up on a public page without going through the same checks.
export function tagsFrom(inv) {
  const t = [];
  if (inv.shipped[0]) t.push({ label: "SHIPPED", value: inv.shipped[0] });
  if (inv.books_count || inv.book_titles[0]) t.push({ label: "READ", value: inv.book_titles[0] || `${inv.books_count} book${inv.books_count === 1 ? "" : "s"}` });
  if (inv.lesson) t.push({ label: "LEARNED", value: inv.lesson.toLowerCase() });
  if (inv.people_note || inv.people_count) t.push({ label: "MATTERED", value: inv.people_note || `${inv.people_count} people` });
  return t;
}

// POST { answers: [{ a } x5], name? } -> public capsule view
export default async (req, context) => {
  if (req.method !== "POST") return bad("Use POST", 405);
  let data;
  try { data = await body(req); } catch { return bad("Couldn't read that request."); }
  const answers = Array.isArray(data.answers) ? data.answers.map((x) => ({ a: typeof x?.a === "string" ? clean(x.a, 500) : "" })) : [];
  if (answers.length !== TOPICS.length) return bad("A capsule needs all five answers.");
  if (answers.every((x) => !x.a)) return bad("Your capsule is empty. Answer at least one question.");
  const name = clean(data.name, 24).replace(/[^\p{L}\p{M} '\-]/gu, "").trim();
  if (!(await allow(req, context, "seal"))) {
    return json({ error: "You've sealed three capsules today. That's the daily limit." }, { status: 429 });
  }

  const { inv, mode } = await buildInventory(answers);
  const no = await addToVault(inv);
  const capsule = {
    id: newId(),
    no,
    name,
    sealedAt: new Date().toISOString(),
    opensAt: OPENS_AT,
    answers: answers.map((x, i) => ({ topic: TOPICS[i].key, a: x.a })),
    inventory: inv,
    tags: tagsFrom(inv),
    mode,
  };
  await capsules().setJSON(capsule.id, capsule);
  return json({ ...publicView(capsule), mode }, { status: 201 });
};

export const config = { path: "/api/seal" };
