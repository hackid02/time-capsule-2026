import { budgetState, DAILY_CAP } from "../lib/budget.mjs";
import { aiConfigured } from "../lib/ai.mjs";
import { totals, summary } from "../lib/vault.mjs";
import { firstQuestion, sealingOpen } from "../lib/capsule.mjs";
import { json } from "../lib/store.mjs";

// GET /api/stats -> counter, Vault summary, today's AI budget, first question
export default async () => {
  const [b, t] = await Promise.all([budgetState(), totals()]);
  const live = aiConfigured() && b.ok;
  return json({
    sealed: t.count,
    vault: summary(t),
    budget: { day_pct: b.dayPct, daily_cap_credits: DAILY_CAP, resets: "00:00 UTC" },
    ai: live ? "live" : "written",
    ai_reason: live ? null : aiConfigured() ? "budget" : "resting",
    sealing_open: sealingOpen(),
    first_question: firstQuestion(),
  });
};

export const config = { path: "/api/stats" };
