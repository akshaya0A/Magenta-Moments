# Magenta Moments — Design Document

> A workplace memory album for T‑Mobile. Your computer nudges you for a candid
> photo at a random moment in the day. You share it with the **forums** you
> belong to — but each forum only opens its "share window" at a different time,
> so a moment you catch at 9am might be perfect for one forum and missed for
> another. Over time the company builds a living, authentic album of its culture.

---

## 1. Goals

**Primary goal**
Build genuine human connection across a large, distributed company by capturing
*real, in‑the‑moment* glimpses of work life — not staged, not scheduled, not
performative.

**Why this is a T‑Mobile product**
T‑Mobile's brand is built on being the **Un‑carrier**: doing things the opposite
of how the stuffy incumbents do them. Most corporate "engagement" tools are
top‑down, scheduled, and fake. Magenta Moments is the Un‑carrier version of a
culture tool — spontaneous, bottom‑up, human, and a little bold.

| Goal | Success looks like |
|------|--------------------|
| Spark spontaneous connection | Employees react to / recognize each other across teams |
| Surface authentic culture | A real album leadership can actually look at, not a highlight reel |
| Lower the bar to participation | One tap to capture, one tap to share — under 10 seconds |
| Respect the employee | Always opt‑in, always skippable, never punitive |
| Reinforce values, not slogans | Forums are organized around T‑Mobile values, lived not posted |

### Non‑goals
- Not a surveillance or productivity‑tracking tool. It never reports *whether* you participated.
- Not a replacement for Slack/Teams — it's an album, not a chat.
- Not a public social network — content stays inside the company.

---

## 2. Core concept & the "two clocks"

There are **two independent timing mechanisms**, and the magic is in how they interact.

1. **The personal moment clock** — once (or a few times) a day, at a *random*
   time, your computer pings you: *"Snap a Magenta Moment."* This is personal and
   unpredictable, so the photo is candid.

2. **The forum window clock** — every forum has its own **share window** (a time
   range during the day). A forum is *open* only during its window.

When you capture a moment, you can only share it to forums whose window is
**open right now**. So:

- Catch a moment at 8:40am → the **Sunrise Standups** forum (07:00–10:00) is open, you can share there.
- Catch a moment at 8:40am → the **Lunch & Learn** forum (11:30–14:00) is closed, you cannot.
- The same person catching a moment at 12:15pm gets the opposite set of options.

This deliberate friction is the point: it spreads contributions across the whole
day, keeps each forum feeling "of its time," and makes sharing feel like catching
a window rather than dumping a backlog.

---

## 3. Features

### MVP (built in this prototype)
- **Random moment prompt** — a nudge appears at a random time; a "Capture" flow opens.
  (Includes a *Trigger a moment now* button so the experience is demoable on command.)
- **Capture** — take a photo from the webcam or upload one, add an optional caption.
- **Forums** — browse forums, each themed around a T‑Mobile value, see its window
  and a live **OPEN / CLOSED** badge.
- **Eligibility engine** — at share time, the app shows only forums you're a member
  of *and* that are currently open.
- **Album feed** — a per‑forum feed plus "My Moments," rendered in the T‑Mobile look.
- **Reactions** — lightweight 🧡 / 👏 / 🔥 reactions to recognize each other.
- **User switching** — a demo control to view the app as different teammates.

### Next (designed for, not built)
- Real auth (SSO / Okta), push notifications, mobile app
- Object storage (S3) + CDN for images, thumbnails
- Moderation queue + reporting
- "Memory rewind" — a year‑in‑review montage per team
- Manager‑free analytics: aggregate, anonymized culture trends only

---

## 4. Thought process & key decisions

- **Candid by design.** A *random* prompt is what separates this from yet another
  photo feed. If people could post anytime, it becomes a performance. The
  randomness is the feature.
- **Windows create rhythm, not exclusion.** Closed windows aren't a punishment —
  they make each forum feel like a place with its own time of day, and they
  naturally distribute content so no single hour is flooded.
- **Opt‑in everything.** Every prompt is skippable with zero cost. The product
  never tracks or surfaces *non*-participation. This is what keeps it human and
  not creepy — a hard requirement for a trust brand.
- **Values as places, not posters.** Instead of a poster that says "Stay Connected,"
  there's a *forum* called Stay Connected where the value is enacted. Culture is
  lived, which is very on‑brand for T‑Mobile.
- **Modular boundaries.** Scheduling, eligibility, storage, and presentation are
  separated so each can be swapped (e.g., JSON store → Postgres, local timer →
  real push) without touching the rest.

---

## 5. System design

```
┌──────────────────────────────────────────────────────────────┐
│                        Browser (client)                       │
│  public/                                                      │
│   ├─ index.html        single-page shell                     │
│   ├─ js/api.js         thin fetch wrapper over the REST API   │
│   ├─ js/app.js         view router + state                   │
│   └─ js/views/*.js     home / forums / album / capture       │
└───────────────▲───────────────────────────┬──────────────────┘
                │  JSON over HTTP            │
┌───────────────┴───────────────────────────▼──────────────────┐
│                     Node + Express (server)                   │
│  server/                                                      │
│   ├─ index.js          app wiring + static hosting           │
│   ├─ routes/           HTTP layer (thin controllers)         │
│   │   ├─ users.js  forums.js  prompts.js  memories.js        │
│   ├─ services/         business logic (pure-ish, testable)   │
│   │   ├─ scheduler.js     random moment timing               │
│   │   ├─ forumService.js  window/open + eligibility engine   │
│   │   └─ memoryService.js create/list/react                  │
│   ├─ store.js          JSON-file persistence (swap for DB)   │
│   └─ config.js         forums, windows, brand values, tuning │
└──────────────────────────────────────────────────────────────┘
                                │
                         server/data/db.json   (state)
                         server/data/uploads/  (images)
```

**Layering rule:** routes never touch the store directly — they call services;
services own the rules; the store only persists. That keeps the interesting logic
(`isOpen`, `eligibleForums`, random scheduling) isolated and unit‑testable.

**Data model (simplified)**
```
User    { id, name, team, avatar, forumIds[] }
Forum   { id, name, value, blurb, window:{startHour,endHour}, color }
Moment  { id, userId, forumId, imagePath, caption, createdAt, reactions:{} }
Prompt  { userId, scheduledAt, expiresAt, status }   // the "moment clock"
```

**The eligibility engine** (the heart of the app), in `forumService.js`:
```
eligibleForums(user, now) =
    forums
      .filter(f => user.forumIds.includes(f.id))   // you're a member
      .filter(f => isOpen(f, now))                  // its window is open now
```

---

## 6. Impact

**For employees** — a low‑effort, genuinely fun way to feel part of something,
especially for remote and frontline staff who rarely share a physical space.

**For culture & leadership** — an honest, unfiltered pulse of company life. Not a
survey score; actual faces and moments. A "memory rewind" at year‑end becomes a
powerful, authentic artifact.

**For the T‑Mobile brand, internally** — it makes the Un‑carrier ethos tangible to
employees: *we even do internal tools differently.* Boldly human, a little
playful, opt‑in and respectful.

**Measuring it (without being creepy):** aggregate, anonymized only — moments
shared per day, forum vibrancy, reaction density, cross‑team reach. Never
per‑person participation scores.

---

## 7. Brand system

| Token | Value | Use |
|-------|-------|-----|
| Magenta | `#E20074` | Primary actions, brand, accents |
| Magenta dark | `#A4006A` | Hover / pressed |
| Ink | `#1A1A1A` | Text, dark surfaces |
| Cloud | `#F6F4F7` | App background |
| White | `#FFFFFF` | Cards |
| Open/positive | `#00A37A` | "Open" window badge |
| Closed | `#9AA0A6` | "Closed" window badge |

Type: system UI / "TeleGrotesk"‑style fallback stack. Rounded cards, generous
whitespace, one bold magenta as the hero color — the modern T‑Mobile feel.

---

## 8. Forums shipped in the seed (each maps to a T‑Mobile value)

| Forum | T‑Mobile value | Window |
|-------|----------------|--------|
| Sunrise Standups | Team of Experts | 07:00–10:00 |
| Magenta Moments | Be Bold / Authentic | 10:00–12:00 |
| Lunch & Learn | Stay Curious | 11:30–14:00 |
| Give Back | Changing the world for good | 14:00–17:00 |
| After Hours | Stay Connected | 17:00–22:00 |

The windows deliberately overlap a little and cover the day, so there's almost
always *something* open — but rarely *everything*.
