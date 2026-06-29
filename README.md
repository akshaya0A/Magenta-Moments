# 🧡 Magenta Moments

A workplace **memory album** for T‑Mobile. At a **random moment** in the day your
computer nudges you for a candid photo. You share it through the **forums** you
belong to — but each forum only opens its share window at a **different time of
day**, so a moment you catch at 9am fits one forum and misses another. Over time
the company builds a living, authentic album of its real culture.

Built to embody the **Un‑carrier** mindset: spontaneous, bottom‑up, human, and
opt‑in — the opposite of stiff top‑down "engagement" tools.

> Full rationale (goals, features, thought process, system design, impact, brand
> system) lives in **[DESIGN.md](DESIGN.md)**.

## The "two clocks" (the core idea)
1. **Moment clock** — a random daily nudge. Candid by design.
2. **Forum window clock** — each forum is OPEN only during its time range.

You can only share to forums that are **yours AND open right now**. That single
rule (in `server/services/forumService.js → eligibleForums`) is the whole magic.

## Run it
```bash
npm install
npm run seed     # optional: loads sample moments so the Album isn't empty
npm start        # http://localhost:3000  (set PORT to change)
```

Try this in the browser:
- **Home** → "Trigger a moment now" → Capture (webcam or upload) → pick open forums → Share.
- **Forums** → see OPEN/CLOSED badges and windows; join/leave.
- **Album** → filter by forum or "My Moments"; react 🧡 👏 🔥.
- **Viewing as** (top right) → switch between teammates to see different memberships/eligibility.

## Architecture (modular by layer)
```
server/
  config.js              forums, windows, brand values, tuning knobs
  store.js               JSON persistence (swap for Postgres/Dynamo)
  services/
    forumService.js      windows + the eligibility engine
    scheduler.js         the random "moment clock"
    memoryService.js     create / list / react to moments
  routes/index.js        thin HTTP controllers
  index.js               app wiring
public/
  index.html, css/styles.css       T‑Mobile brand system
  js/api.js, app.js, capture.js, ui.js
scripts/seed.js          demo data
```
**Layering rule:** routes → services → store. Rules live only in services, so the
storage backend, scheduler, and UI can each be swapped independently.

## Production next steps (designed for, not built)
SSO/Okta auth · real push notifications · S3 + CDN for images · moderation queue ·
aggregate **anonymized‑only** analytics (never per‑person participation tracking).
