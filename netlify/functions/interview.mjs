import { interviewStep, TOPICS } from "../lib/capsule.mjs";
import { allow } from "../lib/limits.mjs";
import { body, bad, json, clean } from "../lib/store.mjs";

// POST { answers: [{ a }] } -> { tag, next, mode }
export default async (req, context) => {
  if (req.method !== "POST") return bad("Use POST", 405);
  let data;
  try { data = await body(req); } catch { return bad("Couldn't read that request."); }
  const answers = Array.isArray(data.answers) ? data.answers.slice(0, TOPICS.length).map((x) => ({ a: typeof x?.a === "string" ? clean(x.a, 500) : "" })) : [];
  if (!answers.length) return bad("Send at least one answer.");
  if (!(await allow(req, context, "interview"))) {
    return json({ error: "You've reached today's limit for interviews. Come back tomorrow." }, { status: 429 });
  }
  return json(await interviewStep(answers));
};

export const config = { path: "/api/interview" };
