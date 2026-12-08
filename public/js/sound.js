// Tiny synthesised sounds (no audio files). Starts only after the visitor interacts.
let ctx = null;
let on = true;
try { on = localStorage.getItem("tc-sound") !== "off"; } catch {}

export const soundOn = () => on;
export function setSound(v) {
  on = v;
  try { localStorage.setItem("tc-sound", v ? "on" : "off"); } catch {}
}

function ac() {
  if (!on || !ctx) return null;
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

// Phones only allow audio that is started inside a tap. Our sounds play a moment later (after the
// server answers), so the audio engine is created and unlocked on the visitor's first tap or key,
// and resumed on every tap after that.
function unlock() {
  try {
    // iPhone: play through the media channel so the silent switch doesn't mute it (Safari 17+)
    if (navigator.audioSession) navigator.audioSession.type = "playback";
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state !== "running") ctx.resume().catch(() => {});
    const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
  } catch {}
}
for (const ev of ["pointerdown", "keydown", "touchend"]) addEventListener(ev, unlock, { passive: true, capture: true });

function tone(c, { f = 440, to = f, t = 0, d = 0.2, type = "sine", g = 0.15 }) {
  const o = c.createOscillator(), v = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, c.currentTime + t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), c.currentTime + t + d);
  v.gain.setValueAtTime(0.0001, c.currentTime + t);
  v.gain.exponentialRampToValueAtTime(g, c.currentTime + t + 0.01);
  v.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t + d);
  o.connect(v).connect(c.destination);
  o.start(c.currentTime + t); o.stop(c.currentTime + t + d + 0.05);
}

function noise(c, { t = 0, d = 0.6, from = 6000, to = 400, g = 0.08 }) {
  const len = Math.floor(c.sampleRate * d);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(); src.buffer = buf;
  const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 0.8;
  bp.frequency.setValueAtTime(from, c.currentTime + t);
  bp.frequency.exponentialRampToValueAtTime(to, c.currentTime + t + d);
  const v = c.createGain(); v.gain.value = g;
  src.connect(bp).connect(v).connect(c.destination);
  src.start(c.currentTime + t);
}

/** A paper tag dropping into the capsule */
export function tick() {
  const c = ac(); if (!c) return;
  tone(c, { f: 1400, to: 900, d: 0.09, type: "triangle", g: 0.16 });
  tone(c, { f: 2100, to: 1800, t: 0.03, d: 0.07, type: "sine", g: 0.08 });
}

/** Lid closing, air hiss, then a soft chime */
export function seal() {
  const c = ac(); if (!c) return;
  tone(c, { f: 160, to: 60, d: 0.22, type: "sine", g: 0.35 });
  tone(c, { f: 900, to: 300, d: 0.05, type: "square", g: 0.04 });
  tone(c, { f: 520, to: 220, d: 0.12, type: "triangle", g: 0.22 }); // the "clack" phone speakers can play
  noise(c, { t: 0.08, d: 0.7, from: 7000, to: 500, g: 0.12 });
  [880, 1320, 1760].forEach((f, i) => tone(c, { f, t: 0.75 + i * 0.09, d: 1.2, type: "sine", g: 0.09 }));
}

export function buzz(pattern) {
  try { navigator.vibrate?.(pattern); } catch {}
}
