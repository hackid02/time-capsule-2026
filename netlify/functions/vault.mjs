import { ask, summary, totals } from "../lib/vault.mjs";
import { allow } from "../lib/limits.mjs";
import { body, bad, json, clean } from "../lib/store.mjs";

// GET  /vault.json        -> aggregate totals (public, agent friendly)
// POST /api/vault/ask     -> { question } -> { answer, mode, capsules }
export default async (req, context) => {
  const path = new URL(req.url).pathname;
  if (path === "/vault.json") {
    if (req.method !== "GET") return bad("Use GET", 405);
    return json(
      { about: "Running totals of every Time Capsule 2026. No single capsule is ever exposed.", ...summary(await totals()) },
      { headers: { "cache-control": "public, max-age=30", "access-control-allow-origin": "*" } },
    );
  }
  // Agents in a browser can call the Vault too (CORS, with the preflight a JSON POST needs).
  const cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type" };
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return bad("Use POST", 405);
  let data;
  try { data = await body(req, 2000); } catch { return bad("Couldn't read that request."); }
  const q = clean(data.question, 160);
  if (q.length < 3) return json({ error: "Ask a question first." }, { status: 400, headers: cors });
  if (!(await allow(req, context, "ask"))) {
    return json({ error: "The Vault has answered a lot of questions from this network today. Try again tomorrow." }, { status: 429, headers: cors });
  }
  return json(await ask(q), { headers: cors });
};

export const config = { path: ["/vault.json", "/api/vault/ask"] };
