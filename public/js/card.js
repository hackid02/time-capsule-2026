// Builds the share card (1200x630 PNG) from a snapshot of the capsule plus its inventory.
// It carries a QR code of the capsule link, so the image alone is enough to get back in 2027.
import qrcode from "../vendor/qrcode.js";
const W = 1200, H = 630;

// Dark modules on a light rounded tile: phone cameras read dark-on-light far more reliably.
function drawQR(x, url, left, top, size) {
  const q = qrcode(0, "L"); q.addData(url); q.make();
  const n = q.getModuleCount(), pad = 8, cell = (size - pad * 2) / n;
  x.fillStyle = "#eef1f4"; x.beginPath(); x.roundRect(left, top, size, size, 12); x.fill();
  x.fillStyle = "#0d1117";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (q.isDark(r, c)) x.fillRect(Math.floor(left + pad + c * cell), Math.floor(top + pad + r * cell), Math.ceil(cell), Math.ceil(cell));
  }
}

function loadImg(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}

export async function makeCard({ snapshot, capsule, url }) {
  await document.fonts?.ready;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d");

  // ground
  const bg = x.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#0d1117"); bg.addColorStop(1, "#06080b");
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const warm = x.createRadialGradient(380, 330, 0, 380, 330, 360);
  warm.addColorStop(0, "rgba(255,170,90,0.28)"); warm.addColorStop(1, "rgba(255,170,90,0)");
  x.fillStyle = warm; x.fillRect(0, 0, W, H);

  // capsule
  if (snapshot) {
    try {
      const img = await loadImg(snapshot);
      const s = Math.min(720 / img.width, 520 / img.height);
      const w = img.width * s, h = img.height * s;
      x.drawImage(img, 380 - w / 2, 330 - h / 2, w, h);
    } catch {}
  }

  // text panel
  const px = 700;
  x.fillStyle = "rgba(255,255,255,0.06)";
  x.strokeStyle = "rgba(255,255,255,0.14)";
  x.beginPath(); x.roundRect(px, 50, 440, 550, 26); x.fill(); x.stroke();

  x.fillStyle = "rgba(238,241,244,0.5)";
  x.font = '500 18px "Geist Mono", monospace';
  x.fillText(`CAPSULE NO. ${String(capsule.no).padStart(5, "0")}`, px + 32, 118);
  const open = capsule.status === "open";
  x.fillStyle = "#ffd2a3";
  const st = open ? "OPEN" : "SEALED";
  x.fillText(st, px + 440 - 32 - x.measureText(st).width, 118);

  x.fillStyle = "#eef1f4";
  x.font = '700 50px "Bricolage Grotesque", sans-serif';
  const who = capsule.name ? `${capsule.name}'s 2026` : "My 2026";
  x.fillText(who, px + 32, 184);
  x.font = '700 50px "Bricolage Grotesque", sans-serif';
  x.fillStyle = "rgba(238,241,244,0.62)";
  x.fillText(open ? "is open." : "is sealed.", px + 32, 238);

  const inv = capsule.inventory;
  const rows = [
    ["SHIPPED", inv.shipped?.[0] || "—"],
    ["READ", inv.book_titles?.[0] || (inv.books_count ? `${inv.books_count} book${inv.books_count === 1 ? "" : "s"}` : "—")],
    ["LEARNED", inv.lesson || "—"],
    ["MATTERED", inv.people_note || (inv.people_count ? `${inv.people_count} ${inv.people_count === 1 ? "person" : "people"}` : "—")],
    ["2027", open ? capsule.prediction || "—" : "prediction sealed"],
  ];
  let y = 300;
  for (const [k, v] of rows) {
    x.fillStyle = "rgba(238,241,244,0.45)"; x.font = '500 16px "Geist Mono", monospace'; x.fillText(k, px + 32, y);
    x.fillStyle = k === "2027" ? "#ffd2a3" : "#eef1f4"; x.font = '500 21px "Geist", sans-serif';
    // Shorten by whole characters (Array.from), so an emoji is never cut in half.
    let t = v; const ch = Array.from(v); while (x.measureText(t).width > 250 && ch.length > 3) { ch.pop(); t = ch.join("").trimEnd() + "…"; }
    x.fillText(t, px + 440 - 32 - x.measureText(t).width, y);
    x.strokeStyle = "rgba(255,255,255,0.08)"; x.beginPath(); x.moveTo(px + 32, y + 16); x.lineTo(px + 408, y + 16); x.stroke();
    y += 40;
  }
  x.fillStyle = "#ffb267";
  x.font = '600 20px "Geist Mono", monospace';
  x.fillText("OPENS 07 DEC 2027", px + 32, 540);
  x.fillStyle = "rgba(238,241,244,0.5)";
  x.font = '500 14px "Geist Mono", monospace';
  x.fillText("SCAN TO OPEN", px + 32, 566);
  drawQR(x, url, px + 440 - 32 - 108, 484, 108);

  // footer line
  x.fillStyle = "rgba(238,241,244,0.55)";
  x.font = '500 18px "Geist Mono", monospace';
  x.fillText(url.replace(/^https?:\/\//, ""), 60, 590);
  x.fillStyle = "rgba(238,241,244,0.85)";
  x.font = '700 22px "Bricolage Grotesque", sans-serif';
  x.fillText("Time Capsule 2026", 60, 60);

  return new Promise((res) => c.toBlob(res, "image/png"));
}
