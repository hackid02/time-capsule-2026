import { publicView } from "../lib/capsule.mjs";
import { capsules, bad, json } from "../lib/store.mjs";

// GET /api/capsule/:id   -> the outside of a capsule, for the app
// GET /c/:id.json        -> the same record for AI agents, with links and a plain description
// GET /c/:id.ics         -> an all-day calendar event on opening day with the link inside, so
//                           people without accounts still find their capsule a year later
export default async (req, context) => {
  const id = String(context.params?.id || "").toLowerCase();
  if (!/^[a-z0-9]{6,16}$/.test(id)) return bad("That isn't a capsule link.", 404);
  const c = await capsules().get(id, { type: "json" });
  if (!c) return bad("No capsule has that link.", 404);
  const view = publicView(c);
  const origin = new URL(req.url).origin;
  if (new URL(req.url).pathname.endsWith(".ics")) {
    return new Response(ics(c, `${origin}/c/${id}`), {
      headers: {
        "content-type": "text/calendar; charset=utf-8",
        "content-disposition": `inline; filename="time-capsule-${String(c.no).padStart(5, "0")}.ics"`,
        "cache-control": "public, max-age=3600",
        "access-control-allow-origin": "*",
      },
    });
  }
  if (new URL(req.url).pathname.endsWith(".json")) {
    return json(
      {
        ...view,
        about: "A sealed Time Capsule 2026. The outside (inventory) is public. The prediction is hidden until opens_at.",
        links: { page: `${origin}/c/${id}`, vault: `${origin}/vault.json`, docs: `${origin}/llms.txt` },
      },
      { headers: { "cache-control": "public, max-age=60", "access-control-allow-origin": "*" } },
    );
  }
  return json(view);
};

// RFC 5545: escape text, CRLF line ends, fold lines longer than 75 bytes.
const esc = (t) => t.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
function fold(line) {
  const out = []; let cur = "";
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch) > (out.length ? 74 : 75)) { out.push(cur); cur = ""; }
    cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}
function ics(c, url) {
  const no = String(c.no).padStart(5, "0");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Time Capsule 2026//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${c.id}@time-capsule-2026.netlify.app`,
    `DTSTAMP:${stamp}`,
    "DTSTART;VALUE=DATE:20271207", "DTEND;VALUE=DATE:20271208",
    `SUMMARY:${esc(`Open my Time Capsule 2026 (No. ${no})`)}`,
    `DESCRIPTION:${esc(`Your 2026 capsule opens today, with your prediction. Open it here: ${url}`)}`,
    `URL:${url}`,
    "TRANSP:TRANSPARENT",
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc("Your Time Capsule 2026 opens today")}`, "TRIGGER:PT9H", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ].map(fold).join("\r\n");
}

export const config = { path: ["/api/capsule/:id", "/c/:id.json", "/c/:id.ics"] };
