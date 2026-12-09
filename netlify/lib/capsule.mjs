import * as z from "zod/v4";
import { randomBytes } from "node:crypto";
import { structured, AIUnavailable } from "./ai.mjs";
import { clean } from "./store.mjs";

export const OPENS_AT = "2027-12-07T00:00:00.000Z";
// Opening day is 7 December wherever you are. 7 December starts first at UTC+14, so capsules open
// from then (6 Dec 10:00 UTC). Nobody waits past their own 7 December, and the 9am calendar
// reminder always arrives after the capsule has opened.
export const OPENS_EARLIEST = Date.parse("2027-12-06T10:00:00.000Z");
// "Sealing closes 31 Dec 2026": open until 31 December has ended everywhere (UTC-12).
export const SEALING_CLOSES = Date.parse("2027-01-01T12:00:00.000Z");
export const sealingOpen = (now = Date.now()) => now < SEALING_CLOSES;

// Written-mode safety net (the AI path has its own public_ok check). Anything that looks like
// contact details or a slur is kept off public pages and out of the Vault.
const CONTACT = /(\+?\d[\d\s().-]{7,}\d)|([^\s@]+@[^\s@]+\.[a-z]{2,})|((https?:\/\/|www\.)\S+)/i;
const SLURS = /\b(n[i1]gg(a|er)s?|f[a4]gg?(ot)?s?|retards?|tr[a4]nn(y|ies)|k[i1]kes?|sp[i1]cs?|ch[i1]nks?|wh[o0]res?|c[u*]nts?|kill (yo)?urself|kys)\b/i;
export const unsafe = (s) => CONTACT.test(s || "") || SLURS.test(s || "");

export const TOPICS = [
  { key: "shipped", label: "SHIPPED", q: "What did you make, finish or ship in 2026? Big or small, it all counts." },
  { key: "read", label: "READ", q: "What did you read this year that actually stuck with you?" },
  { key: "learned", label: "LEARNED", q: "What's one thing 2026 taught you?" },
  { key: "people", label: "MATTERED", q: "Who mattered most to you this year? No names needed, just who they are to you." },
  { key: "prediction", label: "2027", q: "Make one prediction about your own life by December 2027. It stays sealed until then." },
];

export const firstQuestion = () => TOPICS[0].q;

// ---------- interview ----------

const InterviewOut = z.object({
  tag: z.string().describe("2 to 5 lowercase words capturing the last answer in the person's own terms. No quotes, no names of people."),
  next_question: z.string().describe("The next question, under 26 words. Empty string if the interview is finished."),
  public_ok: z.boolean().describe("false if the last answer contains slurs, sexual content, threats, or personal data like phone numbers or addresses"),
});

const INTERVIEW_SYSTEM = `You run a short spoken-style interview for a time capsule called "Time Capsule 2026". The person's answers are sealed until 7 December 2027.
There are exactly five topics, in this order: 1) what they made, finished or shipped in 2026, 2) what they read that stuck with them, 3) one thing 2026 taught them, 4) who mattered most to them (never ask for names), 5) one prediction about their own life by December 2027.
Each turn you get the answers so far. Return:
- tag: a 2 to 5 word lowercase summary of the latest answer, in their words where possible ("a garden bench", "11 books, mostly sci-fi", "say no faster", "my sister", "moving to lisbon"). Replace any person's name with their relationship.
- next_question: the question for the next topic. Make it specific: when it fits naturally, connect it to something they already said ("You built the bench for your mum. What did you read while...?"). Plain words, one question, no emoji, no exclamation marks, under 26 words. For topic 5 mention that it stays sealed until 2027.
Do not compliment, praise or react to their answer ("sounds lovely", "that's amazing", "great", "I love that"). Talk like a calm, curious person, not an assistant.
Never ask for names, contact details, where they live, or anything identifying. If an answer is empty, a joke, or off-topic, accept it kindly and move on.`;

function cleanTag(s) {
  return clean(s, 40).replace(/^["'“”]+|["'“”.]+$/g, "").toLowerCase() || "kept private";
}

const STOP = new Set(["and", "or", "but", "a", "an", "the", "of", "with", "to", "for", "in", "on", "my", "i", "it", "was", "is", "are", "be", "at", "from", "about", "that", "this", "so", "very"]);
// "I finally launched my pottery shop" -> "my pottery shop": drop the "I did" opener so the tag is the thing.
const OPENER = /^(i|we)('ve| have| had)?\s+((finally|just|actually|really|mostly|also|properly)\s+)*(made|built|wrote|shipped|launched|finished|started|created|released|published|read|learned|learnt|got|did|found|realised|realized|discovered|think|thought)\s+(that\s+)?/i;

// First clause of an answer, at most `n` words, without dangling little words at the end.
export function phrase(answer, n = 4) {
  const first = clean(answer, 300).replace(/[“”"]/g, "").split(/[.!?;,\n]| and | but | because /i)[0] || "";
  const words = first.replace(OPENER, "").split(" ").filter(Boolean).slice(0, n);
  while (words.length > 1 && STOP.has(words[words.length - 1].toLowerCase())) words.pop();
  return words.join(" ").toLowerCase();
}

export function fallbackTag(answer) {
  if (unsafe(answer)) return "kept private";
  return phrase(answer, 6) || "left blank";
}

/** answers: [{a}] in topic order. Returns { tag, next, mode } */
export async function interviewStep(answers, { ai = true } = {}) {
  const step = answers.length - 1; // index of the topic just answered
  const nextTopic = TOPICS[step + 1];
  const last = answers[step].a;
  try {
    if (!ai) throw new AIUnavailable("limit");
    const transcript = answers
      .map((x, i) => `Topic ${i + 1} (${TOPICS[i].key}) answer: ${x.a || "(blank)"}`)
      .join("\n");
    const out = await structured({
      system: INTERVIEW_SYSTEM,
      user: `${transcript}\n\nThe latest answer is for topic ${step + 1}. ${nextTopic ? `Write the question for topic ${step + 2} (${nextTopic.key}).` : "This was the last topic, so next_question must be an empty string."}`,
      schema: InterviewOut,
      maxTokens: 1500,
    });
    const q = clean(out.next_question, 220);
    return {
      tag: out.public_ok ? cleanTag(out.tag) : "kept private",
      next: nextTopic ? q || nextTopic.q : null,
      mode: "ai",
    };
  } catch (e) {
    if (!(e instanceof AIUnavailable)) console.error(e);
    return { tag: fallbackTag(last), next: nextTopic ? nextTopic.q : null, mode: "written", reason: e?.message === "budget" ? "budget" : "resting" };
  }
}

// ---------- sealing ----------

const PREDICTION_TOPICS = ["career", "home", "health", "relationships", "money", "learning", "creative", "tech", "travel", "world", "other"];
const ROLES = ["design", "engineering", "writing", "student", "founder", "research", "education", "health", "arts", "other", "unknown"];

const SealOut = z.object({
  shipped: z.array(z.string()).describe("Up to 3 things they made or finished, each 2 to 6 words, lowercase"),
  books_count: z.number().int().describe("How many books or long reads they mention; 0 if none or unclear, 1 if they name one"),
  book_titles: z.array(z.string()).describe("Up to 4 titles or kinds of book they name, short, e.g. 'a cookbook', 'Project Hail Mary'"),
  lesson: z.string().describe("Their lesson as a short sentence-case phrase under 7 words, e.g. 'Say no faster'"),
  lesson_key: z.string().describe("The same lesson normalised to 2-5 lowercase words so similar lessons match, e.g. 'say no more'"),
  people_count: z.number().int().describe("How many people they say mattered, 1 if unclear"),
  people_note: z.string().describe("Who they are, relationships only, never names, under 6 words, e.g. 'my sister and a mentor'"),
  prediction: z.string().describe("Their prediction in first person, under 20 words"),
  prediction_topic: z.enum(PREDICTION_TOPICS),
  role: z.enum(ROLES).describe("Their kind of work if it's clear from the answers, otherwise unknown"),
  public_ok: z.boolean().describe("false if any answer contains slurs, sexual content, threats or personal data"),
});

const SEAL_SYSTEM = `You turn five interview answers into the inventory label of a time capsule. Be faithful to what the person said; do not invent facts. Replace any person's name with the relationship. Keep their tone. Lowercase short items, no emoji, no quotes.
Every answer that isn't "(blank)" must show up on the label, even if it is one word, vague, slang or in another language: shorten it, don't drop it.
- shipped: what they made or finished, in their words. If they say nothing was finished, use what they worked on.
- book_titles: every title, author or kind of reading they name, exactly as written (fix only capital letters).
- lesson: their lesson in their words. A one-word answer like "patience" becomes "Patience".
- people_note: who mattered, as relationships ("my mum", "my team"). If they wrote a name, use "someone close".
- prediction_topic: pick the closest topic; use other only if none fits.`;

export function fallbackInventory(answers) {
  const [shipped, read, learned, people, prediction] = answers.map((x) => clean(x.a, 400));
  const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50 };
  // Only numbers that count something ("12 books", "three friends", or just "12"), so titles and
  // ages like "Fahrenheit 451", "Catch-22" or "my mum, who turned 70" aren't counted.
  const N = "(\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty)";
  const num = (s, nouns) => {
    const t = s.toLowerCase();
    const m = t.match(new RegExp(`(?:^|[^\\w-])${N}\\s+(?:[a-z-]+\\s+)?${nouns}\\b`)) || t.trim().match(new RegExp(`^${N}$`));
    if (!m) return 0;
    return /\d/.test(m[1]) ? Number(m[1]) : WORDS[m[1]];
  };
  const BOOKS = "(books?|novels?|titles|reads|audiobooks?|comics?|memoirs?)";
  const PEOPLE = "(people|persons|friends|folks|of them|mentors|colleagues|humans)";
  // "my mum and two friends" -> 2 parts; "my mum, who turned 70" is one person, so clauses don't count.
  const listed = (s) => (s ? s.split(/,| and | & /i).filter((x) => x.trim() && !/^\s*(who|which|that|because|she|he|they|since|as)\b/i.test(x)).length : 0);
  const short = (s, n) => s.split(/[.!?\n]/)[0].split(" ").slice(0, n).join(" ");
  return {
    shipped: shipped ? [phrase(shipped, 6)] : [],
    books_count: Math.max(num(read, BOOKS) || (read ? 1 : 0), titles(read).length),
    book_titles: titles(read),
    lesson: cap(short(learned.replace(OPENER, ""), 7)),
    lesson_key: phrase(learned, 4),
    people_count: num(people, PEOPLE) || listed(people),
    people_note: /^\d+$/.test(people.trim()) ? "" : phrase(people, 5),
    prediction: short(prediction, 20),
    prediction_topic: guessTopic(prediction),
    role: "unknown",
    public_ok: !answers.some((x) => unsafe(x.a)),
  };
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "");

// "Atomic Habits and The Psychology of Money" -> two titles. "11 books, mostly sci-fi" -> "mostly sci-fi".
function titles(read) {
  if (!read) return [];
  return read.split(/,|;| and | & |\n/i)
    .map((x) => x.trim().replace(/^(i read|reading|read|mostly|like)\s+/i, "").replace(/[.!?]+$/, ""))
    .filter((x) => x && !/^(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty)?\s*(books?|novels?)?(\s+(this|last) year)?$/i.test(x) && !/^(nothing|none|no|not much|n\/a)$/i.test(x))
    .slice(0, 4).map((x) => clean(x, 48));
}

// Used only when the AI is unavailable or leaves the topic as "other". Word starts only, so "ai" doesn't match "said".
const TOPIC_WORDS = [
  ["career", /\b(job|work|career|promot|hired|company|startup|business|client|developer|engineer|boss)/i],
  ["money", /\b(money|save|saving|debt|salary|rich|invest|income|naira|dollars?)\b/i],
  ["home", /\b(move|moving|house|home|apartment|flat|relocat)/i],
  ["relationships", /\b(married|marry|wedding|partner|girlfriend|boyfriend|wife|husband|baby|kids?|child|friends?|family)\b/i],
  ["health", /\b(gym|run|running|marathon|weight|health|fit|fitness|sleep|diet|sober)\b/i],
  ["learning", /\b(learn|degree|school|graduat|course|study|exam|language|university)/i],
  ["creative", /\b(write|writing|album|music|art|paint|film|novel|draw)/i],
  ["travel", /\b(travel|trip|visit|abroad)/i],
  ["tech", /\b(ai|app|apps|code|coding|robot|tech|launch)\b/i],
];
function guessTopic(p) {
  for (const [t, re] of TOPIC_WORDS) if (re.test(p || "")) return t;
  return "other";
}

/** The AI's label, with any field it left blank filled from the person's own words. */
export function backfill(inv, answers) {
  const fb = fallbackInventory(answers);
  const out = { ...inv };
  for (const k of ["shipped", "book_titles"]) if (!out[k]?.length && fb[k].length) out[k] = fb[k];
  for (const k of ["lesson", "lesson_key", "people_note", "prediction"]) if (!clean(out[k] || "", 200) && fb[k]) out[k] = fb[k];
  if (!out.books_count && fb.books_count) out.books_count = fb.books_count;
  out.books_count = Math.max(out.books_count || 0, out.book_titles?.length || 0);
  if ((!out.prediction_topic || out.prediction_topic === "other") && fb.prediction_topic !== "other") out.prediction_topic = fb.prediction_topic;
  return out;
}

export async function buildInventory(answers) {
  try {
    const user = answers.map((x, i) => `${i + 1}. ${TOPICS[i].key}: ${x.a || "(blank)"}`).join("\n");
    const inv = await structured({ system: SEAL_SYSTEM, user, schema: SealOut, maxTokens: 2500 });
    return { inv: tidy(backfill(tidy(inv), answers)), mode: "ai" };
  } catch (e) {
    if (!(e instanceof AIUnavailable)) console.error(e);
    return { inv: tidy(fallbackInventory(answers)), mode: "written" };
  }
}

function tidy(inv) {
  const int = (n, max) => Math.max(0, Math.min(max, Math.round(Number(n) || 0)));
  return {
    shipped: (inv.shipped || []).slice(0, 3).map((s) => clean(s, 48)).filter(Boolean),
    books_count: int(inv.books_count, 300),
    book_titles: (inv.book_titles || []).slice(0, 4).map((s) => clean(s, 48)).filter(Boolean),
    lesson: clean(inv.lesson, 60),
    lesson_key: clean(inv.lesson_key, 40).toLowerCase(),
    people_count: int(inv.people_count, 50),
    people_note: clean(inv.people_note, 48),
    prediction: clean(inv.prediction, 160),
    prediction_topic: PREDICTION_TOPICS.includes(inv.prediction_topic) ? inv.prediction_topic : "other",
    role: ROLES.includes(inv.role) ? inv.role : "unknown",
    public_ok: inv.public_ok !== false,
  };
}

export function newId() {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(10);
  return Array.from(bytes, (b) => abc[b % abc.length]).join("");
}

export const isOpen = (c, now = Date.now()) => now >= Math.min(Date.parse(c.opensAt), OPENS_EARLIEST);

/** What anyone with the link (or an agent) may see. The prediction stays hidden until it opens. */
export function publicView(c, now = Date.now()) {
  const open = isOpen(c, now);
  const hide = !c.inventory.public_ok;
  const inv = c.inventory;
  return {
    id: c.id,
    no: c.no,
    name: c.name || null,
    sealed_at: c.sealedAt,
    opens_at: c.opensAt,
    status: open ? "open" : "sealed",
    inventory: hide
      ? { shipped: [], books_count: inv.books_count, book_titles: [], lesson: "", people_count: inv.people_count, people_note: "", kept_private: true }
      : {
          shipped: inv.shipped,
          books_count: inv.books_count,
          book_titles: inv.book_titles,
          lesson: inv.lesson,
          people_count: inv.people_count,
          people_note: inv.people_note,
        },
    tags: hide ? [] : c.tags.slice(0, 4),
    prediction: open ? inv.prediction : null,
    prediction_topic: inv.prediction_topic,
  };
}
