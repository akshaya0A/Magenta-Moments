// The capture modal: webcam or file upload -> caption -> pick open forums -> share.
// Eligible (open + member) forums are fetched fresh so the "two clocks" rule is
// always enforced at the actual moment of sharing.

import { api } from './api.js';
import { toast } from './ui.js';

let stream = null;
let imageData = null;

function stopCamera() {
  if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
}

function close() {
  stopCamera();
  imageData = null;
  document.getElementById('overlay-root').innerHTML = '';
}

async function startCamera(stage) {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    stage.innerHTML = '<video autoplay playsinline></video>';
    stage.querySelector('video').srcObject = stream;
  } catch {
    stage.innerHTML = '<div class="hint">Camera unavailable. Use “Upload a photo” instead — every Magenta Moment counts. 🧡</div>';
  }
}

function snap(stage) {
  const video = stage.querySelector('video');
  if (!video) return;
  const c = document.createElement('canvas');
  c.width = video.videoWidth; c.height = video.videoHeight;
  c.getContext('2d').drawImage(video, 0, 0);
  imageData = c.toDataURL('image/jpeg', 0.85);
  stopCamera();
  stage.innerHTML = `<img src="${imageData}" alt="Captured moment">`;
}

function onFile(file, stage) {
  const reader = new FileReader();
  reader.onload = () => { imageData = reader.result; stopCamera(); stage.innerHTML = `<img src="${imageData}" alt="Captured moment">`; };
  reader.readAsDataURL(file);
}

export async function openCapture(onShared) {
  const eligible = await api.eligibleForums();
  const root = document.getElementById('overlay-root');

  root.innerHTML = `
    <div class="overlay">
      <div class="modal">
        <div class="modal-head">Capture your Magenta Moment <button class="x" id="cap-x">×</button></div>
        <div class="modal-body">
          <div class="capture-stage" id="stage"><div class="hint">Starting camera…</div></div>
          <div class="row">
            <button class="btn ghost sm" id="cap-snap">📸 Take photo</button>
            <label class="btn ghost sm" style="text-align:center">⬆️ Upload a photo
              <input id="cap-file" type="file" accept="image/*" hidden>
            </label>
          </div>
          <textarea class="caption-input" id="cap-caption" rows="2" maxlength="240" placeholder="Say something about this moment… (optional)"></textarea>
          <div class="share-to">
            <h4>Share to forums open right now</h4>
            <div id="cap-forums"></div>
          </div>
          <div class="row"><button class="btn" id="cap-share" style="flex:1">Share moment</button></div>
        </div>
      </div>
    </div>`;

  const stage = document.getElementById('stage');
  await startCamera(stage);

  const forumsEl = document.getElementById('cap-forums');
  if (eligible.length === 0) {
    forumsEl.innerHTML = `<div class="empty" style="padding:20px">No forums are open to you right now — that’s the magic of the windows. Try again at another time of day, or join more forums.</div>`;
  } else {
    forumsEl.innerHTML = eligible.map((f) => `
      <label class="share-opt" data-id="${f.id}">
        <input type="checkbox" value="${f.id}" checked>
        <span class="nm">${f.name}</span>
        <span class="wl">${f.windowLabel} · open</span>
      </label>`).join('');
    forumsEl.querySelectorAll('.share-opt').forEach((opt) => {
      const sync = () => opt.classList.toggle('checked', opt.querySelector('input').checked);
      sync();
      opt.querySelector('input').addEventListener('change', sync);
    });
  }

  document.getElementById('cap-x').onclick = close;
  document.getElementById('cap-snap').onclick = () => imageData ? startCamera(stage) : snap(stage);
  document.getElementById('cap-file').onchange = (e) => e.target.files[0] && onFile(e.target.files[0], stage);

  document.getElementById('cap-share').onclick = async () => {
    if (!imageData) return toast('Take or upload a photo first');
    const forumIds = [...forumsEl.querySelectorAll('input:checked')].map((i) => i.value);
    if (forumIds.length === 0) return toast('Pick at least one open forum');
    try {
      const { created } = await api.createMoment({ forumIds, image: imageData, caption: document.getElementById('cap-caption').value });
      close();
      toast(`Shared to ${created.length} forum${created.length > 1 ? 's' : ''} 🧡`);
      onShared && onShared();
    } catch (e) { toast(e.message); }
  };
}
