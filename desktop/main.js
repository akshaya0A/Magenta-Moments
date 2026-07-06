// Magenta Moments — desktop widget (Electron main process)
//
// This is the "your computer nudges you" half of the product, made real: a small
// always-on-top card that lives on the desktop, polls the existing Magenta
// Moments server, fires a native OS notification the moment a nudge goes active,
// and jumps you straight into the capture flow in the web app.
//
// It reuses the server's own auth + API. Because Magenta Moments uses a
// session cookie (Entra in prod, dev-login locally), we open the real web app in
// a login window that shares a persistent session partition, and poll the API
// with that same session so every request is authenticated as the signed-in
// employee. No tokens are stored by the widget itself.

const {
  app, BrowserWindow, Tray, Menu, nativeImage, session, ipcMain, Notification, shell,
} = require('electron');
const path = require('path');

// Where the Magenta Moments server is running. Override with:
//   MAGENTA_SERVER=http://localhost:4000 npm start
const SERVER = (process.env.MAGENTA_SERVER || 'http://localhost:3000').replace(/\/$/, '');
const POLL_MS = Number(process.env.MAGENTA_POLL_MS || 5000);
const PARTITION = 'persist:magenta-moments';

let widget = null;   // the floating widget window
let login = null;    // the real web app (used for sign-in + capture)
let tray = null;
let pollTimer = null;
let lastPhase = null; // to detect scheduled -> active transitions for notifications

// ---------------------------------------------------------------------------
// Windows
// ---------------------------------------------------------------------------

function createWidget() {
  widget = new BrowserWindow({
    width: 320,
    height: 380,
    resizable: false,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    fullscreenable: false,
    hasShadow: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  widget.setAlwaysOnTop(true, 'floating');
  widget.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  widget.loadFile(path.join(__dirname, 'widget.html'));
  widget.once('ready-to-show', () => widget.show());
  widget.on('closed', () => { widget = null; });
}

// Open (or focus) the real web app window. `hashOrPath` lets us deep-link, e.g.
// bringing the app forward so the user can capture.
function openApp(targetPath = '/') {
  const url = SERVER + targetPath;
  if (login && !login.isDestroyed()) {
    login.loadURL(url);
    login.show();
    login.focus();
    return login;
  }
  login = new BrowserWindow({
    width: 1024,
    height: 760,
    title: 'Magenta Moments',
    webPreferences: {
      partition: PARTITION, // <- shares cookies with our API polling session
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  login.loadURL(url);
  login.on('closed', () => { login = null; });
  return login;
}

// ---------------------------------------------------------------------------
// Tray
// ---------------------------------------------------------------------------

function trayIcon() {
  const img = nativeImage.createFromPath(path.join(__dirname, 'assets', 'trayTemplate.png'));
  if (process.platform === 'darwin') img.setTemplateImage(true);
  return img.isEmpty()
    ? nativeImage.createFromDataURL(FALLBACK_ICON)
    : img;
}

function createTray() {
  tray = new Tray(trayIcon());
  tray.setToolTip('Magenta Moments');
  const menu = Menu.buildFromTemplate([
    { label: 'Show widget', click: () => { if (!widget) createWidget(); else { widget.show(); widget.focus(); } } },
    { label: 'Hide widget', click: () => widget && widget.hide() },
    { type: 'separator' },
    { label: 'Open Magenta Moments', click: () => openApp('/') },
    { label: 'Trigger a moment now', click: () => triggerMoment() },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
  tray.on('click', () => {
    if (!widget) return createWidget();
    widget.isVisible() ? widget.hide() : (widget.show(), widget.focus());
  });
}

// ---------------------------------------------------------------------------
// Networking — all calls use the shared session so cookies authenticate us.
// ---------------------------------------------------------------------------

function ses() { return session.fromPartition(PARTITION); }

async function apiGet(pathname) {
  const res = await ses().fetch(SERVER + pathname, { headers: { Accept: 'application/json' } });
  if (res.status === 401) return { __unauth: true };
  if (!res.ok) throw new Error(`${pathname} -> ${res.status}`);
  return res.json();
}

async function apiPost(pathname) {
  const res = await ses().fetch(SERVER + pathname, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: '{}',
  });
  if (res.status === 401) return { __unauth: true };
  if (!res.ok) throw new Error(`${pathname} -> ${res.status}`);
  return res.json();
}

// ---------------------------------------------------------------------------
// Poll loop: fetch identity + prompt + open forums, push a single snapshot to
// the widget renderer, and fire a notification on scheduled -> active.
// ---------------------------------------------------------------------------

async function poll() {
  let snapshot = { connected: false, signedIn: false };
  try {
    const me = await apiGet('/auth/me');
    if (me.__unauth || !me || !me.id) {
      snapshot = { connected: true, signedIn: false };
      lastPhase = null;
    } else {
      const [prompt, forums] = await Promise.all([
        apiGet('/api/prompt'),
        apiGet('/api/forums/eligible'),
      ]);
      const openForums = Array.isArray(forums) ? forums : [];
      snapshot = {
        connected: true,
        signedIn: true,
        user: { name: me.name, team: me.team, avatar: me.avatar },
        prompt,
        openForums: openForums.map((f) => ({ id: f.id, name: f.name, color: f.color, windowLabel: f.windowLabel })),
      };

      // Notify only on the transition into an active moment.
      if (prompt && prompt.phase === 'active' && lastPhase && lastPhase !== 'active') {
        notifyMoment(openForums.length);
      }
      lastPhase = prompt ? prompt.phase : null;
    }
  } catch (e) {
    snapshot = { connected: false, signedIn: false, error: e.message };
    lastPhase = null;
  }

  if (widget && !widget.isDestroyed()) widget.webContents.send('snapshot', snapshot);
}

function startPolling() {
  if (pollTimer) clearInterval(pollTimer);
  poll();
  pollTimer = setInterval(poll, POLL_MS);
}

function notifyMoment(openCount) {
  if (!Notification.isSupported()) return;
  const body = openCount > 0
    ? `Snap a candid photo — ${openCount} forum${openCount === 1 ? '' : 's'} open right now.`
    : 'Snap a candid photo before the moment expires.';
  const n = new Notification({ title: '🧡 Magenta Moment!', body, silent: false });
  n.on('click', () => {
    if (widget) { widget.show(); widget.focus(); }
    openApp('/');
  });
  n.show();
  if (widget && !widget.isDestroyed()) {
    widget.show();
    widget.flashFrame(true);
  }
}

async function triggerMoment() {
  try { await apiPost('/api/prompt/trigger'); await poll(); }
  catch (e) { /* surfaced on next poll via error state */ }
}

// ---------------------------------------------------------------------------
// IPC from the widget renderer
// ---------------------------------------------------------------------------

ipcMain.handle('trigger-moment', () => triggerMoment());
ipcMain.handle('open-app', (_e, p) => { openApp(typeof p === 'string' ? p : '/'); });
ipcMain.handle('sign-in', () => { openApp('/'); });
ipcMain.handle('refresh', () => poll());
ipcMain.on('hide-widget', () => widget && widget.hide());

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

const single = app.requestSingleInstanceLock();
if (!single) {
  app.quit();
} else {
  app.on('second-instance', () => { if (widget) { widget.show(); widget.focus(); } });

  app.whenReady().then(() => {
    if (process.platform === 'darwin' && app.dock) app.dock.hide(); // widget lives in the tray
    createWidget();
    createTray();
    startPolling();

    app.on('activate', () => { if (!widget) createWidget(); });
  });

  app.on('window-all-closed', (e) => {
    // Keep running in the tray even if the login window is closed.
  });
}

// A tiny magenta dot as a last-resort tray icon if assets/trayTemplate.png is
// missing, so the app is never invisible.
const FALLBACK_ICON =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAWklEQVR4nGNgGAWjYBSMglEwCkbBKBgFo2AUjIJRMApGwSgYBaNgFIyCUTAKRsEoGAWjYBSMglEwCkbBKBgFo2AUjIJRMApGwSgYBaNgFIyCUTAKRgEAt0wA/euM4o0AAAAASUVORK5CYII=';
