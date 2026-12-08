import { getStore } from "@netlify/blobs";
import { update } from "../lib/store.mjs";

// Hidden check that conditional writes are atomic on real Netlify Blobs.
// Uses its own store ("selftest"), never the real capsules. Needs the SELFTEST_KEY header.
export default async (req) => {
  const key = process.env.SELFTEST_KEY;
  if (!key || req.headers.get("x-selftest-key") !== key) return new Response("Not found", { status: 404 });
  const store = getStore({ name: "selftest", consistency: "strong" });
  const url = new URL(req.url);
  const run = url.searchParams.get("run") || "default";
  if (req.method === "POST") {
    const t = await update(store, `counter/${run}`, { n: 0, seen: [] }, (c) => ({ n: c.n + 1, seen: [...c.seen, c.n + 1] }));
    return Response.json({ got: t.n });
  }
  return Response.json((await store.get(`counter/${run}`, { type: "json" })) ?? { n: 0, seen: [] });
};

export const config = { path: "/api/selftest" };
