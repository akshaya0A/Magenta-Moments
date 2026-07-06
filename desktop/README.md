# 🧡 Magenta Moments — Desktop Widget

The "your computer nudges you" half of Magenta Moments, made real.

A small, always-on-top desktop card that lives in your system tray. It polls the
existing Magenta Moments server, fires a **native OS notification** the instant a
random moment goes active, shows the **forums that are open right now**, and jumps
you straight into capture in the web app.

It doesn't reimplement any logic — it reuses the server's own auth and API. The
two clocks (moment clock + forum window clock) still live entirely in
`server/services`.

## What it shows

- **Moment status** — a live countdown to your next nudge, or a big magenta
  "It's your moment!" with an expiry countdown when one is active.
- **Open right now** — chips for the forums that are both yours *and* open,
  straight from `GET /api/forums/eligible`.
- **Capture now / Trigger / Open app** — one-tap actions; Trigger calls
  `POST /api/prompt/trigger` so you can demo on command.
- **Native notification** — the moment a nudge fires, you get an OS notification
  and the widget flashes, even if the browser tab is closed.

## Setup

This folder is meant to sit next to the web app, e.g. as `desktop/` inside the
`Magenta-Moments` repo. It talks to the server over HTTP, so the two stay
completely decoupled.

```bash
# 1. Start the web app (from the repo root) in one terminal
npm install
npm run seed        # optional sample data
npm start           # serves http://localhost:3000

# 2. Start the widget (from this desktop/ folder) in another terminal
cd desktop
npm install         # installs Electron
npm start
```

The widget appears as a floating card and a tray icon (🧡). On first run it's
signed out — click **Sign in to T-Mobile**, complete login in the window that
opens (dev login locally, Entra SSO in production), and the widget picks up your
session automatically.

## How auth works (no tokens stored here)

Magenta Moments authenticates with a **session cookie**. The widget opens the
real web app in a window that uses a persistent Electron session partition
(`persist:magenta-moments`), and polls the API using that **same** session — so
every request is authenticated as the signed-in employee. The widget never sees
or stores a password or token itself.

## Configuration

Environment variables (all optional):

| Variable | Default | Purpose |
|----------|---------|---------|
| `MAGENTA_SERVER` | `http://localhost:3000` | Where the web app is running |
| `MAGENTA_POLL_MS` | `5000` | How often to poll the server (ms) |

```bash
MAGENTA_SERVER=http://localhost:4000 npm start
```

## Files

```
desktop/
  main.js        Electron main: windows, tray, polling, notifications, IPC
  preload.js     Secure bridge (contextIsolation) between renderer and main
  widget.html    The card markup + T-Mobile brand styling
  widget.js      Renderer: renders snapshots, sends intents (no network)
  assets/
    trayTemplate.png   Tray icon (macOS template-image ready)
  package.json   Electron app manifest
```

## Notes / production next steps

- **Deep-link to capture.** Today "Capture now" brings the web app forward. If the
  app adds a route like `/#capture`, change the `openApp('/')` calls in `main.js`
  and `widget.js` to `openApp('/#capture')` to land directly in the capture flow.
- **Auto-launch at login** (`app.setLoginItemSettings`) and packaging
  (electron-builder) are intentionally left out of the prototype.
- **Respectful by design** — mirrors the app's ethos: every nudge is skippable,
  nothing about *non*-participation is ever tracked or shown.
```
