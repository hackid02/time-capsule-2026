import { getStore } from "@netlify/blobs";

// capsules: one JSON document per sealed capsule, keyed by id
// meta: vault totals, budget ledger, per-visitor limits, cached Vault answers
export const capsules = () => getStore({ name: "capsules", consistency: "strong" });
export const meta = () => getStore({ name: "meta", consistency: "strong" });

export const today = () => new Date().toISOString().slice(0, 10);
export const thisMonth = () => new Date().toISOString().slice(0, 7);

export async function readJSON(store, key, fallback) {
  const v = await store.get(key, { type: "json" });
  return v ?? fallback;
}

/**
 * Read-modify-write that is safe when many requests hit the same key at once.
 * Uses Blobs conditional writes (etag match / only-if-new) and retries on conflict.
 * `fn(current)` returns the next value; the committed value is returned.
 */
export async function update(store, key, fallback, fn, tries = 12) {
  for (let i = 0; i < tries; i++) {
    const cur = await store.getWithMetadata(key, { type: "json" });
    const next = fn(structuredClone(cur?.data ?? fallback));
    const res = cur
      ? await store.setJSON(key, next, { onlyIfMatch: cur.etag })
      : await store.setJSON(key, next, { onlyIfNew: true });
    if (res.modified) return next;
    await new Promise((r) => setTimeout(r, 15 + Math.random() * 40 * (i + 1)));
  }
  throw new Error(`busy: ${key}`);
}

export const json = (data, init = {}) =>
  Response.json(data, {
    ...init,
    headers: { "cache-control": "no-store", ...(init.headers || {}) },
  });

export const bad = (message, status = 400) => json({ error: message }, { status });

export async function body(req, maxBytes = 12000) {
  const text = await req.text();
  if (text.length > maxBytes) throw new Error("too large");
  try { return JSON.parse(text || "{}"); } catch { throw new Error("bad json"); }
}

// Strip control characters and trim to a length. Used on everything a visitor types.
export function clean(s, max) {
  return String(s ?? "")
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .replace(/[\uD800-\uDBFF]$/, ""); // don't leave half an emoji at the cut
}
