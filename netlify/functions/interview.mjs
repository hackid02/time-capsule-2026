import { interviewStep, sealingOpen, TOPICS } from "../lib/capsule.mjs";
import { allow } from "../lib/limits.mjs";
import { body, bad, json, clean } from "../lib/store.mjs";

// POST { answers: [{ a }] } -> { tag, next, mode }
export default async (req, context) => {
  if (req.method !== "POST") return bad("Use POST", 405);
  if (!sealingOpen()) return bad("Sealing closed on 31 December 2026. Capsules open on 7 December 2027.", 410);
  let data;
  try { data = await body(req); } catch { return bad("Couldn't read that request."); }
  const answers = Array.isArray(data.answers) ? data.answers.slice(0, TOPICS.length).map((x) => ({ a: typeof x?.a === "string" ? clean(x.a, 500) : "" })) : [];
  if (!answers.length) return bad("Send at least one answer.");
  // Over the per-network limit: carry on with the written questions instead of stopping someone mid-interview.
  const ai = await allow(req, context, "interview");
  return json(await interviewStep(answers, { ai }));
};

export const config = { path: "/api/interview" };
