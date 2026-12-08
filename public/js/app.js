import { tick, seal as sealSound, buzz, soundOn, setSound } from "./sound.js";
import { makeCard } from "./card.js";

const $ = (id) => document.getElementById(id);
const LABELS = ["SHIPPED", "READ", "LEARNED", "MATTERED", "2027"];
const KEYS = ["shipped", "read", "learned", "people", "prediction"];
const OPENS = Date.UTC(2027, 11, 7);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};

const state = {
  mode: "home",
  answers: [],
  questions: [$("ivQ").textContent],
  tags: [],
  capsule: null,
  busy: false,
  previewing: false,
};

// ---------------------------------------------------------------- 3D scene (optional)
let scene = null;
const sceneReady = import("./scene.js")
  .then(({ createScene }) => {
    scene = createScene($("scene"));
    for (const t of state.tags) scene.addTag(t.label, t.value, { instant: true });
    if (state.mode === "sealed" || state.mode === "view") scene.setSealed(state.capsule?.status !== "open");
  })
  .catch((e) => { console.warn("3D view unavailable", e); document.documentElement.classList.add("no-webgl"); });

// ---------------------------------------------------------------- helpers
function setMode(m) { state.mode = m; document.body.dataset.mode = m; }
function show(pane) {
  for (const id of ["ivPane", "donePane", "sealedPane", "viewPane"]) $(id).hidden = id !== pane;
}
let toastT;
function toast(msg) {
  const t = $("toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 3200);
}
async function api(path, opts = {}) {
  const res = await fetch(path, { headers: { "content-type": "application/json" }, ...opts });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Try again in a moment.");
  return data;
}
const pad = (n, l) => String(n).padStart(l, "0");
const capNo = (n) => `No. ${pad(n, 5)}`;
const capUrl = (id) => `${location.origin}/c/${id}`;
const fmtSealed = (iso) => {
  const d = new Date(iso);
  return `${pad(d.getUTCDate(), 2)} ${d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" }).toUpperCase()} ${d.getUTCFullYear()} · ${pad(d.getUTCHours(), 2)}:${pad(d.getUTCMinutes(), 2)} UTC`;
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------------------------------------------------------------- header: theme, sound, menu, scroll
(function header() {
  const root = document.documentElement, btn = $("themeBtn"), mq = matchMedia("(prefers-color-scheme: light)");
  const current = () => root.dataset.theme || (mq.matches ? "light" : "dark");
  const label = () => btn.setAttribute("aria-label", current() === "light" ? "Switch to dark mode" : "Switch to light mode");
  btn.addEventListener("click", () => { const n = current() === "light" ? "dark" : "light"; root.dataset.theme = n; try { localStorage.setItem("tc-theme", n); } catch {} label(); });
  mq.addEventListener("change", label); label();

  const sb = $("soundBtn");
  const sl = () => { sb.setAttribute("aria-pressed", String(soundOn())); sb.setAttribute("aria-label", soundOn() ? "Sound on" : "Sound off"); };
  sb.addEventListener("click", () => { setSound(!soundOn()); sl(); if (soundOn()) tick(); });
  sl();

  const site = $("site");
  const onScroll = () => site.classList.toggle("scrolled", scrollY > 12 || !$("menu").hidden);
  addEventListener("scroll", onScroll, { passive: true }); onScroll();
  const mb = $("menuBtn"), menu = $("menu");
  const setMenu = (o) => { menu.hidden = !o; mb.setAttribute("aria-expanded", String(o)); mb.setAttribute("aria-label", o ? "Close menu" : "Open menu"); onScroll(); };
  mb.addEventListener("click", () => setMenu(menu.hidden));
  menu.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });
})();

// ---------------------------------------------------------------- countdown
(function countdown() {
  const el = { d: $("cd-d"), h: $("cd-h"), m: $("cd-m"), s: $("cd-s") };
  const t1 = () => {
    const t = Math.max(0, OPENS - Date.now()) / 1000;
    el.d.textContent = pad(Math.floor(t / 86400), 3); el.h.textContent = pad(Math.floor((t % 86400) / 3600), 2);
    el.m.textContent = pad(Math.floor((t % 3600) / 60), 2); el.s.textContent = pad(Math.floor(t % 60), 2);
  };
  t1(); setInterval(t1, 1000);
})();

// ---------------------------------------------------------------- inventory panel
function setRow(i, text, { fresh = false, secret = false } = {}) {
  const li = $("inv").querySelector(`[data-k="${KEYS[i]}"]`);
  const v = li.lastElementChild;
  li.classList.toggle("empty", !text);
  v.textContent = text || "—";
  v.classList.toggle("blur", secret && !!text);
  if (secret && text) v.setAttribute("aria-label", "Hidden until 2027"); else v.removeAttribute("aria-label");
  if (fresh) { li.classList.remove("fresh"); void li.offsetWidth; li.classList.add("fresh"); }
}
function fillFromCapsule(c) {
  const inv = c.inventory;
  setRow(0, inv.shipped.join(", "));
  setRow(1, inv.book_titles.length ? `${inv.books_count > 1 ? inv.books_count + " books · " : ""}${inv.book_titles[0]}` : inv.books_count ? `${inv.books_count} book${inv.books_count === 1 ? "" : "s"}` : "");
  setRow(2, inv.lesson ? `“${inv.lesson}”` : "");
  setRow(3, inv.people_note || (inv.people_count ? `${inv.people_count} ${inv.people_count === 1 ? "person" : "people"}` : ""));
  if (c.status === "open") setRow(4, c.prediction || "");
  else setRow(4, "sealed until 2027", { secret: true });
  if (inv.kept_private) setRow(0, "kept private");
  $("invNo").textContent = `Capsule ${capNo(c.no)}`;
}

// ---------------------------------------------------------------- interview
function renderProgress() {
  const n = state.answers.length;
  $("ivStep").textContent = `${Math.min(n + 1, 5)} / 5`;
  [...$("ivProgress").children].forEach((el, i) => el.classList.toggle("on", i <= n));
}
function renderHistory() {
  const h = $("ivHistory");
  h.hidden = state.answers.length === 0;
  h.innerHTML = state.answers.map((x) => `<div class="ans">${x.a ? esc(x.a) : "<em>Skipped</em>"}</div>`).join("");
  h.scrollTop = h.scrollHeight;
}
let typeT;
function typeQuestion(q) {
  const el = $("ivQ");
  clearInterval(typeT);
  if (reduce) { el.textContent = q; return; }
  let i = 0; el.innerHTML = '<span></span><i class="caret" aria-hidden="true"></i>';
  const span = el.firstChild;
  typeT = setInterval(() => {
    i += 2; span.textContent = q.slice(0, i);
    if (i >= q.length) { clearInterval(typeT); el.textContent = q; }
  }, 16);
}
function saveDraft() {
  if (state.mode === "sealed" || state.mode === "view") return;
  store.set("tc-draft", { answers: state.answers, questions: state.questions, tags: state.tags });
}
function addTagFor(i, tag) {
  const value = i === 4 ? "sealed ▮▮▮" : tag;
  state.tags.push({ label: LABELS[i], value });
  scene?.addTag(LABELS[i], value);
  setRow(i, i === 4 ? state.answers[4].a || "" : tag, { fresh: true, secret: i === 4 });
}
function finishInterview() {
  show("donePane");
  const b = $("sealBtn");
  b.disabled = false; b.classList.add("ready");
  $("sealHint").textContent = "Ready when you are.";
}

async function submitAnswer(text) {
  if (state.busy || state.answers.length >= 5) return;
  if (state.mode === "home") setMode("interview");
  state.busy = true;
  const i = state.answers.length;
  state.answers.push({ a: text.trim().slice(0, 500) });
  renderHistory(); renderProgress();
  $("ivA").value = ""; $("ivNext").classList.add("busy"); $("ivA").disabled = true;
  $("ivQ").innerHTML = '<span style="color:var(--fg-3)">Listening</span><span class="typing" aria-hidden="true"><i></i><i></i><i></i></span>';
  try {
    const res = await api("/api/interview", { method: "POST", body: JSON.stringify({ answers: state.answers }) });
    addTagFor(i, res.tag);
    tick(); buzz(8);
    if (res.mode === "written") $("modeNote").hidden = false;
    if (res.next) { state.questions.push(res.next); typeQuestion(res.next); }
    else finishInterview();
    saveDraft();
  } catch (e) {
    state.answers.pop();
    $("ivA").value = text; renderHistory(); renderProgress();
    $("ivQ").textContent = state.questions[i];
    toast(e.message);
  } finally {
    state.busy = false; $("ivNext").classList.remove("busy"); $("ivA").disabled = false;
    if (state.answers.length < 5) $("ivA").focus({ preventScroll: true });
  }
}

$("ivForm").addEventListener("submit", (e) => { e.preventDefault(); submitAnswer($("ivA").value); });
$("ivSkip").addEventListener("click", () => submitAnswer(""));
$("ivA").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("ivForm").requestSubmit(); }
});
$("ivA").addEventListener("focus", () => { if (state.mode === "home") setMode("interview"); });
$("redoBtn").addEventListener("click", () => { store.del("tc-draft"); location.href = "/#start"; location.reload(); });

function restoreDraft() {
  const d = store.get("tc-draft", null);
  if (!d?.answers?.length) return;
  state.answers = d.answers.slice(0, 5); state.questions = d.questions || state.questions; state.tags = d.tags || [];
  setMode("interview");
  state.answers.forEach((x, i) => setRow(i, i === 4 ? x.a : state.tags[i]?.value, { secret: i === 4 }));
  renderHistory(); renderProgress();
  if (state.answers.length >= 5) finishInterview();
  else $("ivQ").textContent = state.questions[state.answers.length] || state.questions.at(-1);
}

// ---------------------------------------------------------------- sealing
$("sealBtn").addEventListener("click", async () => {
  if (state.answers.length < 5 || state.busy) return;
  const b = $("sealBtn");
  state.busy = true; b.classList.add("busy"); b.classList.remove("ready"); b.textContent = "Sealing";
  try {
    const c = await api("/api/seal", { method: "POST", body: JSON.stringify({ answers: state.answers, name: $("nameIn").value }) });
    state.capsule = c;
    store.del("tc-draft");
    const mine = store.get("tc-mine", []); mine.unshift(c.id); store.set("tc-mine", [...new Set(mine)].slice(0, 10));
    await sceneReady;
    scene?.setSealed(true, { ceremony: true });
    sealSound(); buzz([18, 70, 40]);
    history.pushState({ id: c.id }, "", `/c/${c.id}`);
    enterSealed(c, { fresh: true });
    loadStats();
  } catch (e) {
    toast(e.message);
    b.classList.add("ready"); b.textContent = "Seal the capsule";
  } finally {
    state.busy = false; b.classList.remove("busy");
  }
});

function lockCards(c, { fresh = false } = {}) {
  $("invCard").classList.add("is-sealed");
  const st = $("status"); st.textContent = c.status === "open" ? "OPEN" : "SEALED"; st.classList.toggle("sealed", c.status !== "open");
  $("stamp").textContent = `SEALED · ${fmtSealed(c.sealed_at)}`;
  const b = $("sealBtn"); b.disabled = true; b.textContent = c.status === "open" ? "Opened" : "Sealed"; b.classList.add("ghost");
  $("sealHint").textContent = c.status === "open" ? "This capsule has opened." : "Sealed. It opens on 7 December 2027.";
  fillFromCapsule(c);
  if (fresh) $("invCard").querySelectorAll("li").forEach((li) => { li.classList.remove("fresh"); void li.offsetWidth; li.classList.add("fresh"); });
}

function enterSealed(c, opts) {
  setMode("sealed");
  show("sealedPane");
  $("sealedNo").textContent = capNo(c.no);
  $("capLink").textContent = capUrl(c.id).replace(/^https?:\/\//, "");
  $("calBtn").href = `/c/${c.id}.ics`;
  $("gcalLink").href = "https://calendar.google.com/calendar/render?" + new URLSearchParams({
    action: "TEMPLATE", text: `Open my Time Capsule 2026 (${capNo(c.no)})`,
    dates: "20271207/20271208", details: `Your 2026 capsule opens today, with your prediction. Open it here: ${capUrl(c.id)}`,
  });
  $("heroKicker").textContent = `Capsule ${capNo(c.no)}`;
  $("heroTitle").textContent = "Sealed until 7 December 2027.";
  $("previewBtn").hidden = c.status === "open";
  $("heroLede").textContent = "Share the outside with anyone. Your prediction stays hidden until the capsule opens, even from you.";
  lockCards(c, opts);
  showMine(c.id);
}

function showMine(id) { $("mineLink").href = `/c/${id}`; }

function enterView(c) {
  setMode("view");
  show("viewPane");
  const open = c.status === "open";
  $("viewLabel").textContent = `Capsule ${capNo(c.no)}`;
  $("viewTitle").textContent = open ? "This capsule is open." : `${c.name ? c.name + "'s" : "This"} 2026 is sealed.`;
  $("viewText").textContent = open
    ? "It was sealed in December 2026. The prediction is on the right."
    : "It opens on 7 December 2027. The outside shows what's inside. The prediction stays hidden until then.";
  $("heroKicker").textContent = `Capsule ${capNo(c.no)}`;
  $("heroTitle").textContent = c.name ? `${c.name}'s 2026.` : "Someone's 2026.";
  $("heroLede").textContent = open ? "Opened on 7 December 2027." : "Sealed in glass until 7 December 2027. You can seal your own in about three minutes.";
  $("viewPreviewBtn").hidden = open;
  lockCards(c);
}

// ---------------------------------------------------------------- share
$("copyBtn").addEventListener("click", async () => {
  const url = capUrl(state.capsule.id);
  try { await navigator.clipboard.writeText(url); toast("Link copied"); }
  catch { const r = document.createRange(); r.selectNodeContents($("capLink")); getSelection().removeAllRanges(); getSelection().addRange(r); toast("Press Ctrl+C to copy"); }
});
async function cardBlob() {
  await sceneReady;
  return makeCard({ snapshot: scene?.snapshot(), capsule: state.capsule, url: capUrl(state.capsule.id) });
}
$("cardBtn").addEventListener("click", async () => {
  const b = $("cardBtn"); b.classList.add("busy");
  try {
    const blob = await cardBlob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `time-capsule-${pad(state.capsule.no, 5)}.png`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Image saved");
  } catch { toast("Couldn't make the image. Try again."); }
  finally { b.classList.remove("busy"); }
});
$("shareBtn").addEventListener("click", async () => {
  const c = state.capsule, url = capUrl(c.id);
  const text = "I sealed my 2026 in a glass time capsule. It opens on 7 December 2027.";
  try {
    if (navigator.canShare) {
      const blob = await cardBlob();
      const file = new File([blob], "time-capsule-2026.png", { type: "image/png" });
      if (navigator.canShare({ files: [file] })) { await navigator.share({ title: "Time Capsule 2026", text, url, files: [file] }); return; }
    }
    if (navigator.share) { await navigator.share({ title: "Time Capsule 2026", text, url }); return; }
    await navigator.clipboard.writeText(`${text} ${url}`); toast("Link copied, ready to paste");
  } catch (e) { if (e?.name !== "AbortError") toast("Sharing isn't available here. Use Copy instead."); }
});

// opening-day preview: clears the glass for a few seconds, without revealing the prediction
function preview(btn) {
  if (state.previewing || !state.capsule) return;
  state.previewing = true;
  const old = btn.textContent;
  btn.textContent = "Previewing 7 Dec 2027…"; btn.disabled = true;
  scene?.setSealed(false, { ceremony: true }); sealSound(); buzz([10, 40, 10]);
  $("status").textContent = "PREVIEW";
  setRow(4, "your prediction appears here", { fresh: true });
  setTimeout(() => {
    scene?.setSealed(true, { ceremony: true });
    $("status").textContent = "SEALED"; setRow(4, "sealed until 2027", { secret: true, fresh: true });
    btn.textContent = old; btn.disabled = false; state.previewing = false;
  }, 5200);
}
$("previewBtn").addEventListener("click", (e) => preview(e.currentTarget));
$("viewPreviewBtn").addEventListener("click", (e) => preview(e.currentTarget));

// ---------------------------------------------------------------- start buttons
function goStart(e) {
  if (state.mode === "sealed" || state.mode === "view") { e.preventDefault(); location.href = "/#start"; return; }
  e.preventDefault();
  $("start").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  if (state.answers.length < 5) setTimeout(() => $("ivA").focus({ preventScroll: true }), reduce ? 0 : 450);
}
document.querySelectorAll("[data-start]").forEach((a) => a.addEventListener("click", goStart));

// ---------------------------------------------------------------- vault + stats
function renderBars(v) {
  $("barsN").textContent = `n = ${v.capsules.toLocaleString()}`;
  const rows = v.top_lessons.slice(0, 5);
  if (!rows.length) return;
  const max = rows[0].n;
  $("barRows").innerHTML = rows.map((r) =>
    `<div class="bar-row"><span>${esc(r.lesson)}</span><span class="n">${r.n}</span><div class="track"><i style="width:${((r.n / max) * 100).toFixed(1)}%"></i></div></div>`).join("");
  $("barRows").style.display = "grid"; $("barRows").style.gap = "14px";
}
async function loadStats() {
  try {
    const s = await api("/api/stats");
    $("liveCount").textContent = `${s.sealed.toLocaleString()} sealed`;
    $("budgetBar").style.width = `${s.budget.day_pct}%`;
    $("budgetMeter").setAttribute("aria-valuenow", s.budget.day_pct);
    $("budgetPct").textContent = `${s.budget.day_pct}% used`;
    $("aiMode").textContent = s.ai === "live" ? "AI interviewer is live" : "Written questions today";
    if (s.ai !== "live" && state.mode !== "sealed") $("modeNote").hidden = false;
    renderBars(s.vault);
    if (!state.answers.length && s.first_question) $("ivQ").textContent = state.questions[0] = s.first_question;
  } catch { $("aiMode").textContent = "Status unavailable"; }
}
async function askVault(q) {
  q = q.trim(); if (q.length < 3) return;
  const a = $("answer"); a.classList.add("swap", "loading");
  $("vaultAsk").classList.add("busy");
  try {
    const r = await api("/api/vault/ask", { method: "POST", body: JSON.stringify({ question: q }) });
    a.textContent = r.answer;
    $("source").textContent = r.capsules ? `From ${r.capsules.toLocaleString()} capsule${r.capsules === 1 ? "" : "s"} · ${r.mode === "ai" ? "answered by AI from the totals" : "written answer from the totals"}` : "";
  } catch (e) { a.textContent = e.message; $("source").textContent = ""; }
  finally { a.classList.remove("swap", "loading"); $("vaultAsk").classList.remove("busy"); }
}
$("vaultForm").addEventListener("submit", (e) => { e.preventDefault(); askVault($("vaultQ").value); });
document.querySelectorAll(".chip").forEach((c) => c.addEventListener("click", () => {
  document.querySelectorAll(".chip").forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
  $("vaultQ").value = c.textContent; askVault(c.textContent);
}));

// ---------------------------------------------------------------- footer wordmark: drifts on its own, scrolling flings it along
(() => {
  const track = document.querySelector(".giant-track");
  if (!track || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let x = 0, vel = 0, lastY = scrollY, lastT = 0, raf = 0;
  const frame = (t) => {
    const dt = Math.min(64, t - (lastT || t)); lastT = t;
    vel *= Math.pow(0.9, dt / 16);
    x -= (0.03 + vel) * dt;                       // base drift ≈ 30px/s, plus scroll fling
    const half = track.scrollWidth / 2;
    if (half) x = ((x % half) - half) % half;     // seamless wrap: copies 3–4 repeat 1–2
    track.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
    raf = requestAnimationFrame(frame);
  };
  addEventListener("scroll", () => { vel += (scrollY - lastY) * 0.02; vel = Math.max(-3, Math.min(3, vel)); lastY = scrollY; }, { passive: true });
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !raf) { lastT = 0; raf = requestAnimationFrame(frame); }
    else if (!e.isIntersecting && raf) { cancelAnimationFrame(raf); raf = 0; }
  }).observe(track);
})();

// ---------------------------------------------------------------- routing
async function route() {
  const m = location.pathname.match(/^\/c\/([a-z0-9]{6,16})\/?$/);
  if (!m) {
    const mine = store.get("tc-mine", []);
    if (mine[0]) showMine(mine[0]);
    restoreDraft();
    if (location.hash === "#start" && state.answers.length < 5) setTimeout(() => $("ivA").focus({ preventScroll: true }), 300);
    return;
  }
  try {
    const c = await api(`/api/capsule/${m[1]}`);
    state.capsule = c;
    state.tags = c.tags.map((t) => ({ ...t }));
    if (c.status !== "open") state.tags.push({ label: "2027", value: "sealed ▮▮▮" });
    else if (c.prediction) state.tags.push({ label: "2027", value: c.prediction.slice(0, 40) });
    if (scene) { scene.clearTags(); state.tags.forEach((t) => scene.addTag(t.label, t.value, { instant: true })); }
    const mine = store.get("tc-mine", []).includes(c.id);
    if (mine) enterSealed(c); else enterView(c);
    scene?.setSealed(c.status !== "open");
    document.title = `${c.name ? c.name + "'s" : "A"} 2026 · Time Capsule`;
  } catch (e) {
    toast(e.message);
    history.replaceState(null, "", "/");
  }
}
addEventListener("popstate", () => location.reload());

route();
loadStats();

// year ruler: place the "today" marker
(function ruler() {
  const start = Date.UTC(2026, 11, 7), p = Math.min(1, Math.max(0, (Date.now() - start) / (OPENS - start)));
  const el = $("tlNow"); el.style.left = `${(p * 100).toFixed(2)}%`;
  if (p >= 1) el.firstChild.textContent = "Opened";
})();
