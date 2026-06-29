// Optional demo seed: writes a fresh db.json with a handful of sample moments so
// the Album isn't empty on first run. Generates lightweight SVG "photos" (no
// binary assets to ship). Run: `npm run seed`.

import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';
import { seedForums, seedUsers } from '../server/config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'server', 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

const svgPhoto = (a, b, emoji, label) => `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
  <rect width="640" height="480" fill="url(#g)"/>
  <text x="320" y="240" font-size="140" text-anchor="middle" dominant-baseline="central">${emoji}</text>
  <text x="320" y="400" font-size="30" fill="rgba(255,255,255,.9)" text-anchor="middle"
        font-family="Helvetica, Arial, sans-serif" font-weight="700">${label}</text>
</svg>`;

const SAMPLES = [
  { user: 'u_alex', forum: 'sunrise', a: '#E20074', b: '#A4006A', emoji: '☕️', label: 'Morning at the Seattle store', caption: 'Doors open, coffee’s hot. Let’s go team!' },
  { user: 'u_sam', forum: 'sunrise', a: '#6C2BD9', b: '#E20074', emoji: '🌅', label: 'Bellevue sunrise', caption: 'Standup with a view today.' },
  { user: 'u_jordan', forum: 'magenta', a: '#E20074', b: '#1A1A1A', emoji: '🎧', label: 'Care team, headset on', caption: 'Bold hair, bold attitude. Un-carrier all day.' },
  { user: 'u_jordan', forum: 'lunch', a: '#00A37A', b: '#6C2BD9', emoji: '🥗', label: 'Lunch & Learn', caption: 'Learning Kubernetes over a salad. Stay curious!' },
  { user: 'u_sam', forum: 'giveback', a: '#6C2BD9', b: '#A4006A', emoji: '🌳', label: 'Park cleanup', caption: 'Changing the world for good, one bag at a time.' },
  { user: 'u_alex', forum: 'afterhours', a: '#1A1A1A', b: '#E20074', emoji: '🎸', label: 'After hours jam', caption: 'Connection beyond the headset 🧡' },
];

async function main() {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const moments = [];

  for (const s of SAMPLES) {
    const file = `seed_${s.forum}_${randomUUID().slice(0, 6)}.svg`;
    await fs.writeFile(path.join(UPLOAD_DIR, file), svgPhoto(s.a, s.b, s.emoji, s.label));
    moments.unshift({
      id: randomUUID(),
      userId: s.user,
      forumId: s.forum,
      imagePath: `/uploads/${file}`,
      caption: s.caption,
      createdAt: new Date(Date.now() - Math.random() * 6 * 3600_000).toISOString(),
      reactions: {
        heart: seedUsers.slice(0, 1 + Math.floor(Math.random() * 3)).map((u) => u.id),
        clap: Math.random() > 0.5 ? [seedUsers[2].id] : [],
        fire: Math.random() > 0.6 ? [seedUsers[1].id] : [],
      },
    });
  }

  const db = { users: structuredClone(seedUsers), forums: structuredClone(seedForums), moments, prompts: {} };
  await fs.writeFile(path.join(DATA_DIR, 'db.json'), JSON.stringify(db, null, 2));
  console.log(`Seeded ${moments.length} moments into ${path.join(DATA_DIR, 'db.json')}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
