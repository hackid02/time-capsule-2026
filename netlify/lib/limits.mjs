import { createHash } from "node:crypto";
import { meta, today, update } from "./store.mjs";

// Per-visitor daily limits. The IP is hashed with the date, so nothing identifying is stored
// and yesterday's hashes can't be linked to today's.
// Generous enough for an office, school or mobile network that shares one IP; the daily AI budget
// is the real cost limit (after it, everything uses the written fallback).
export const LIMITS = { interview: 120, seal: 12, ask: 40 };

function visitor(req, context) {
  const ip = context?.ip || req.headers.get("x-nf-client-connection-ip") || "local";
  return createHash("sha256").update(`${ip}|${today()}|tc26`).digest("hex").slice(0, 20);
}

export async function allow(req, context, kind) {
  // Local testing only (set in .env, which is never deployed)
  if (process.env.LIMITS_OFF === "1") return true;
  const key = `limits/${today()}/${kind}/${visitor(req, context)}`;
  let over = false;
  await update(meta(), key, { n: 0 }, (cur) => {
    over = cur.n >= LIMITS[kind];
    return over ? cur : { n: cur.n + 1 };
  });
  return !over;
}
