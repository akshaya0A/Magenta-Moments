// View router + state for the single-page client. Renders three tabs (Home,
// Forums, Album) and wires the user switcher and capture flow.

import { api, auth } from './api.js';
import { openCapture } from './capture.js';
import { toast, timeAgo, escapeHtml } from './ui.js';
import { renderLogin } from './login.js';

const app = document.getElementById('app');
const shell = document.getElementById('shell');
let me = null;
let view = 'home';
let albumFilter = 'all';
let forums = [];

// ---- bootstrap ----------------------------------------------------------
async function boot() {
  try {
    me = await auth.me(); // 401 if not signed in
  } catch (e) {
    if (e.status === 401) return renderLogin(boot);
    throw e;
  }
  shell.style.display = '';
  renderShell();
  render();
  // Poll the moment clock so the prompt can fire on its own.
  setInterval(refreshPromptBanner, 5000);
}

function renderShell() {
  document.getElementById('userswitch').innerHTML = `
    <div class="me-chip">
      <div class="avatar sm">${me.avatar}</div>
      <div class="me-id"><div class="me-name">${escapeHtml(me.name)}</div><div class="me-mail">${escapeHtml(me.email || '')}</div></div>
      <button class="signout" id="signout" title="Sign out">Sign out</button>
    </div>`;
  document.getElementById('signout').onclick = async () => {
    await auth.logout();
    me = null;
    shell.style.display = 'none';
    app.innerHTML = '';
    renderLogin(boot);
  };
  document.querySelectorAll('.tab').forEach((t) => {
    t.onclick = () => { view = t.dataset.view; document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === t)); render(); };
  });
}

function render() {
  if (view === 'home') return renderHome();
  if (view === 'forums') return renderForums();
  if (view === 'album') return renderAlbum();
}

// ---- Home: the moment clock --------------------------------------------
async function renderHome() {
  app.innerHTML = `
    <h1 class="page-title">Hi ${me.name.split(' ')[0]} 🧡</h1>
    <p class="page-sub">Your computer will nudge you for a candid moment at a random time today. When it does, share it with whatever forums are open.</p>
    <div id="banner"></div>
    <div id="home-feed"></div>`;
  await refreshPromptBanner();

  const moments = await api.moments();
  document.getElementById('home-feed').innerHTML = `
    <h2 class="page-title" style="font-size:20px;margin-top:30px">Latest across T-Mobile</h2>
    ${moments.length ? `<div class="feed">${moments.slice(0, 9).map(momentCard).join('')}</div>` : emptyState('No moments yet', 'Be the first to capture one.')}`;
  wireReacts(document.getElementById('home-feed'));
}

async function refreshPromptBanner() {
  const banner = document.getElementById('banner');
  if (!banner || view !== 'home') return;
  const status = await api.prompt();
  if (status.phase === 'active') {
    banner.innerHTML = `
      <div class="moment-banner">
        <div class="pulse"></div>
        <div><h2>It’s a Magenta Moment!</h2><p>Snap what’s in front of you right now — the candid stuff is the good stuff.</p></div>
        <div class="spacer"></div>
        <button class="btn" id="capture-now" style="background:#fff;color:var(--magenta)">📸 Capture</button>
      </div>`;
    document.getElementById('capture-now').onclick = () => openCapture(() => render());
  } else {
    const mins = Math.ceil(status.secondsUntil / 60);
    banner.innerHTML = `
      <div class="moment-banner idle">
        <div><h2>No moment right now</h2><p>Next nudge in about ${mins} minute${mins === 1 ? '' : 's'}. Can’t wait? Trigger one for the demo.</p></div>
        <div class="spacer"></div>
        <button class="btn" id="trigger">Trigger a moment now</button>
      </div>`;
    document.getElementById('trigger').onclick = async () => { await api.triggerPrompt(); refreshPromptBanner(); };
  }
}

// ---- Forums -------------------------------------------------------------
async function renderForums() {
  forums = await api.forums();
  app.innerHTML = `
    <h1 class="page-title">Forums</h1>
    <p class="page-sub">Each forum lives a T-Mobile value and opens its share window at a different time of day. Join the ones that fit your rhythm.</p>
    <div class="grid">${forums.map(forumCard).join('')}</div>`;
  app.querySelectorAll('[data-join]').forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.join;
      forums = b.dataset.member === 'true' ? await api.leaveForum(id) : await api.joinForum(id);
      me = await api.me();
      renderForums();
    };
  });
}

function forumCard(f) {
  return `
    <div class="card">
      <div class="forum-top" style="background:${f.color}"></div>
      <div class="card-pad">
        <div class="forum-head">
          <div>
            <div class="forum-value">${f.value}</div>
            <h3 class="forum-name">${f.name}</h3>
          </div>
          <span class="badge ${f.isOpen ? 'open' : 'closed'}">${f.isOpen ? 'OPEN' : 'CLOSED'}</span>
        </div>
        <p class="forum-blurb">${f.blurb}</p>
        <div class="forum-meta">
          <span class="window-pill">🕑 ${f.windowLabel}</span>
          <span>· ${f.memberCount} member${f.memberCount === 1 ? '' : 's'}</span>
        </div>
        <div style="margin-top:16px">
          <button class="btn ${f.isMember ? 'ghost' : ''} sm" data-join="${f.id}" data-member="${f.isMember}">
            ${f.isMember ? 'Leave forum' : 'Join forum'}
          </button>
        </div>
      </div>
    </div>`;
}

// ---- Album --------------------------------------------------------------
async function renderAlbum() {
  forums = await api.forums();
  const moments = albumFilter === 'mine'
    ? await api.moments('?mine=1')
    : await api.moments(albumFilter === 'all' ? '' : `?forumId=${albumFilter}`);

  const chips = [['all', 'All'], ['mine', 'My Moments'], ...forums.map((f) => [f.id, f.name])];
  app.innerHTML = `
    <h1 class="page-title">The Album</h1>
    <p class="page-sub">A living, candid record of life at T-Mobile — one real moment at a time.</p>
    <div class="chips">
      ${chips.map(([id, label]) => `<button class="chip ${albumFilter === id ? 'active' : ''}" data-filter="${id}">${label}</button>`).join('')}
    </div>
    ${moments.length ? `<div class="feed">${moments.map(momentCard).join('')}</div>` : emptyState('Nothing here yet', 'Moments shared to this forum will appear here.')}`;

  app.querySelectorAll('[data-filter]').forEach((c) => { c.onclick = () => { albumFilter = c.dataset.filter; renderAlbum(); }; });
  wireReacts(app);
}

// ---- shared bits --------------------------------------------------------
const REACT_EMOJI = { heart: '🧡', clap: '👏', fire: '🔥' };

function momentCard(m) {
  return `
    <div class="card moment" data-id="${m.id}">
      <img src="${m.imagePath}" alt="Moment by ${escapeHtml(m.author?.name || '')}">
      <div class="moment-body">
        <div class="moment-author">
          <div class="avatar">${m.author?.avatar || '?'}</div>
          <div><div class="who">${escapeHtml(m.author?.name || 'Someone')}</div><div class="when">${escapeHtml(m.author?.team || '')}</div></div>
        </div>
        <span class="tag" style="color:${m.forumColor}">${escapeHtml(m.forumName || '')}</span>
        ${m.caption ? `<p class="caption">${escapeHtml(m.caption)}</p>` : ''}
        <div class="reacts">
          ${Object.entries(REACT_EMOJI).map(([k, e]) => `
            <button class="react" data-react="${k}" data-moment="${m.id}">${e} <span>${m.reactionCounts[k] || ''}</span></button>`).join('')}
          <span style="margin-left:auto;font-size:12px;color:var(--muted);align-self:center">${timeAgo(m.createdAt)}</span>
        </div>
      </div>
    </div>`;
}

function wireReacts(scope) {
  scope.querySelectorAll('[data-react]').forEach((b) => {
    b.onclick = async () => {
      try {
        const updated = await api.react(b.dataset.moment, b.dataset.react);
        b.querySelector('span').textContent = updated.reactionCounts[b.dataset.react] || '';
        b.classList.toggle('on');
      } catch (e) { toast(e.message); }
    };
  });
}

function emptyState(title, sub) {
  return `<div class="empty"><div class="big">🧡</div><strong>${title}</strong><div>${sub}</div></div>`;
}

boot().catch((e) => { app.innerHTML = `<div class="empty"><div class="big">⚠️</div>${e.message}</div>`; });
