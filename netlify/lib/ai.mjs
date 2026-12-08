import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { budgetState, charge } from "./budget.mjs";

// The cheapest current Claude model, chosen with the user to stay inside the free plan.
export const MODEL = "claude-haiku-5-5";

export class AIUnavailable extends Error {}

// The AI Gateway injects ANTHROPIC_API_KEY and ANTHROPIC_BASE_URL into functions once the site
// has had a production deploy. AI_DISABLED=1 forces the written fallback (used for local work).
export function aiConfigured() {
  return process.env.AI_DISABLED !== "1" && Boolean(process.env.ANTHROPIC_BASE_URL || process.env.ANTHROPIC_API_KEY);
}

let client;
// Functions get about 10 seconds. Give the AI 7, with no retry, so a slow reply turns into the
// written fallback instead of a timeout error.
const getClient = () => (client ??= new Anthropic({ maxRetries: 0, timeout: 7_000 }));

/** One structured call. Throws AIUnavailable when the AI is off, over budget, or fails. */
export async function structured({ system, user, schema, maxTokens = 2000 }) {
  if (!aiConfigured()) throw new AIUnavailable("not configured");
  const budget = await budgetState();
  if (!budget.ok) throw new AIUnavailable("budget");
  let res;
  try {
    res = await getClient().messages.parse({
      model: MODEL,
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: user }],
      output_config: { effort: "low", format: zodOutputFormat(schema) },
    });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) throw new AIUnavailable("rate limited");
    if (err instanceof Anthropic.APIError) throw new AIUnavailable(`api ${err.status}`);
    throw new AIUnavailable(err?.message || "request failed");
  }
  await charge(res.usage);
  if (res.stop_reason === "refusal" || res.stop_reason === "max_tokens" || !res.parsed_output) {
    throw new AIUnavailable(`stop ${res.stop_reason}`);
  }
  return res.parsed_output;
}
