# Time Capsule 2026

**Seal your 2026. Open it on 7 December 2027.**

Live: **https://time-capsule-2026.netlify.app**

Demo video (2:39): [download time-capsule-demo.mp4](https://github.com/hackid02/time-capsule-2026/releases/download/demo-v1/time-capsule-demo.mp4) · [release page](https://github.com/hackid02/time-capsule-2026/releases/tag/demo-v1)

An AI interviewer asks you five questions about your year: what you shipped, what you read, what it taught you, who mattered, and one prediction for 2027. Your answers become the label of a 3D glass capsule that frosts over when sealed. Next December it clears, and your prediction is revealed.

Every capsule also adds to **The Vault**, a shared record of 2026 you can ask questions in plain words ("What did people read most?"). It answers only from running totals, never from a single capsule, and predictions stay sealed, so it only knows what they're about.

Made for [Netlify Unwrapped](https://www.netlify.com/unwrapped/) 2026.

## No accounts

There's no sign-up, no email and no password. Your capsule's link is your key. To make sure you still have it next December:

- **Add to calendar** gives you an all-day event on 7 Dec 2027 with the link inside (`/c/<id>.ics`), or a Google Calendar link
- **Save image** gives you a share card with a QR code that opens the capsule
- The browser you sealed in remembers it ("My capsule" in the footer)

## Built on Netlify

| Primitive | What it does here |
|---|---|
| **AI Gateway** | Runs the interviewer, the capsule label and Vault answers (Claude Haiku, structured output). No API key in the code: the Gateway injects it. |
| **Blobs** | Stores capsules and the Vault totals. Writes use conditional `update()` so two people sealing at once never overwrite each other. |
| **Functions** | `interview`, `seal`, `capsule`, `vault`, `stats` in `netlify/functions` |

### Staying free

The site runs on the free plan, and if credits ran out every site on the account would pause. So:

- a hard **daily and monthly AI budget**, tracked from real token usage (`netlify/lib/budget.mjs`), shown live in the footer
- when it's reached, the interview switches to **written questions** and the Vault answers from the totals without AI, so nothing breaks
- **per-visitor daily limits** (hashed IP, never stored raw), a 7-second AI timeout, and cached Vault answers

### For AI agents

- `GET /c/<id>.json`: the outside of a capsule (the prediction is `null` until it opens)
- `GET /c/<id>.ics`: the opening-day calendar event
- `GET /vault.json`: running totals across every capsule
- `/llms.txt`: notes for agents

## Run it locally

```sh
npm install
npm run dev            # http://localhost:8889
node scripts/e2e.mjs   # end-to-end test against the local server (it seals test capsules)
```

For local work, put `AI_DISABLED=1` and `LIMITS_OFF=1` in `.env` to use the written fallback and skip rate limits.

The front end is plain HTML, CSS and JavaScript in `public/`, with Three.js for the capsule (`public/js/scene.js`). There's no build step.

## Credits

- [Three.js](https://threejs.org) 0.160 (MIT)
- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4 by Kazuhiko Arase (MIT)
- Type: Bricolage Grotesque and Geist

MIT licence · by [hackid02](https://github.com/hackid02)
