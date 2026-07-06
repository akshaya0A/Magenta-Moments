// Widget renderer. Pure presentation: it receives a snapshot from the main
// process and renders it, and sends named intents back. No network here.

const $ = (id) => document.getElementById(id);

const els = {
  who: $('who'), avatar: $('avatar'), userName: $('userName'), userTeam: $('userTeam'),
  status: $('status'), statusBig: $('statusBig'), statusSub: $('statusSub'),
  forumsBlock: $('forumsBlock'), chips: $('chips'),
  signInBtn: $('signInBtn'), captureBtn: $('captureBtn'), secondaryRow: $('secondaryRow'),
  triggerBtn: $('triggerBtn'), openBtn: $('openBtn'),
  refreshBtn: $('refreshBtn'), hideBtn: $('hideBtn'), banner: $('banner'),
};

// Wire buttons to main-process intents.
els.signInBtn.onclick = () => window.magenta.signIn();
els.captureBtn.onclick = () => window.magenta.openApp('/');
els.openBtn.onclick = () => window.magenta.openApp('/');
els.triggerBtn.onclick = () => { els.triggerBtn.disabled = true; window.magenta.triggerMoment(); };
els.refreshBtn.onclick = () => window.magenta.refresh();
els.hideBtn.onclick = () => window.magenta.hide();

let latestPrompt = null; // kept for the local 1s countdown ticker

function fmtCountdown(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m >= 60) { const h = Math.floor(m / 60); return `${h}h ${m % 60}m`; }
  return `${m}:${String(r).padStart(2, '0')}`;
}

function renderStatus() {
  const p = latestPrompt;
  els.status.classList.remove('active');

  if (!p) {
    els.statusBig.textContent = 'No moment scheduled';
    els.statusSub.textContent = '';
    return;
  }
  if (p.phase === 'active') {
    const remaining = (new Date(p.expiresAt).getTime() - Date.now()) / 1000;
    els.status.classList.add('active');
    els.statusBig.textContent = "🧡 It's your moment!";
    els.statusSub.innerHTML = `Capture it — expires in <span class="countdown">${fmtCountdown(remaining)}</span>`;
  } else if (p.phase === 'scheduled') {
    const until = typeof p.secondsUntil === 'number'
      ? p.secondsUntil
      : (new Date(p.scheduledAt).getTime() - Date.now()) / 1000;
    els.statusBig.textContent = 'Next moment soon';
    els.statusSub.innerHTML = `Nudge in <span class="countdown">${fmtCountdown(until)}</span> — stay candid`;
  } else { // expired
    els.statusBig.textContent = 'Moment passed';
    els.statusSub.textContent = 'A fresh one is on the way';
  }
}

function renderChips(forums) {
  els.chips.innerHTML = '';
  if (!forums || forums.length === 0) {
    const span = document.createElement('span');
    span.className = 'empty';
    span.textContent = 'No forums open right now.';
    els.chips.appendChild(span);
    return;
  }
  for (const f of forums) {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.style.background = f.color || 'var(--magenta)';
    chip.textContent = f.name;
    chip.title = f.windowLabel ? `Window ${f.windowLabel}` : f.name;
    els.chips.appendChild(chip);
  }
}

function showSignedOut() {
  els.who.hidden = true;
  els.forumsBlock.hidden = true;
  els.captureBtn.hidden = true;
  els.secondaryRow.hidden = true;
  els.signInBtn.hidden = false;
  els.status.classList.remove('active');
  els.statusBig.textContent = 'Welcome to Magenta Moments';
  els.statusSub.textContent = 'Sign in to start catching moments';
  latestPrompt = null;
}

function showSignedIn(snap) {
  const u = snap.user || {};
  els.who.hidden = false;
  els.avatar.textContent = u.avatar || (u.name ? u.name[0] : '–');
  els.userName.textContent = u.name || 'You';
  els.userTeam.textContent = u.team || '';
  els.signInBtn.hidden = true;
  els.captureBtn.hidden = false;
  els.secondaryRow.hidden = false;
  els.forumsBlock.hidden = false;
  els.triggerBtn.disabled = false;

  latestPrompt = snap.prompt || null;
  // Capture button only makes sense while a moment is live.
  const active = latestPrompt && latestPrompt.phase === 'active';
  els.captureBtn.textContent = active ? 'Capture now' : 'Open Magenta Moments';

  renderChips(snap.openForums);
  renderStatus();
}

function setBanner(snap) {
  if (!snap.connected) {
    els.banner.hidden = false;
    els.banner.className = 'banner bad';
    els.banner.textContent = 'Server offline — start it with npm start';
  } else {
    els.banner.hidden = true;
  }
}

// Receive snapshots from main.
window.magenta.onSnapshot((snap) => {
  setBanner(snap);
  if (!snap.connected) {
    els.who.hidden = true; els.forumsBlock.hidden = true;
    els.captureBtn.hidden = true; els.secondaryRow.hidden = true; els.signInBtn.hidden = true;
    els.status.classList.remove('active');
    els.statusBig.textContent = 'Waiting for server…';
    els.statusSub.textContent = '';
    latestPrompt = null;
    return;
  }
  if (!snap.signedIn) return showSignedOut();
  showSignedIn(snap);
});

// Local 1-second ticker so the countdown feels live between server polls.
setInterval(() => { if (latestPrompt) renderStatus(); }, 1000);
