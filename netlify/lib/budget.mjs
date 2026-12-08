import { meta, readJSON, today, thisMonth, update } from "./store.mjs";

// claude-haiku-5-5 list price, USD per 1M tokens (prompts under 100K tokens)
const PRICE_IN = 0.1;
const PRICE_OUT = 0.5;
// Netlify AI Gateway converts provider cost to credits at $1 = 180 credits
const CREDITS_PER_USD = 180;

// Hard caps. The free plan has 300 credits a month for everything, including the Week 1 site,
// so AI gets a fixed slice and the rest stays untouched.
export const DAILY_CAP = Number(process.env.DAILY_AI_CREDITS ?? 6);
export const MONTHLY_CAP = Number(process.env.MONTHLY_AI_CREDITS ?? 90);

export function costCredits(u = {}) {
  const input =
    (u.input_tokens || 0) +
    (u.cache_creation_input_tokens || 0) * 1.25 +
    (u.cache_read_input_tokens || 0) * 0.1;
  const usd = (input * PRICE_IN + (u.output_tokens || 0) * PRICE_OUT) / 1e6;
  return usd * CREDITS_PER_USD;
}

export async function budgetState() {
  const store = meta();
  const [day, month] = await Promise.all([
    readJSON(store, `budget/day/${today()}`, { credits: 0, calls: 0 }),
    readJSON(store, `budget/month/${thisMonth()}`, { credits: 0, calls: 0 }),
  ]);
  return {
    day,
    month,
    dayPct: Math.min(100, Math.round((day.credits / DAILY_CAP) * 100)),
    ok: day.credits < DAILY_CAP && month.credits < MONTHLY_CAP,
  };
}

export async function charge(usage) {
  const c = costCredits(usage);
  const store = meta();
  await Promise.all(
    [`budget/day/${today()}`, `budget/month/${thisMonth()}`].map((key) =>
      update(store, key, { credits: 0, calls: 0 }, (cur) => ({ credits: cur.credits + c, calls: cur.calls + 1 })).catch((e) => console.error(e)),
    ),
  );
  return c;
}
