// Creating, listing, and reacting to moments. Images arrive as base64 data URLs
// (webcam/upload) and are written to disk; only the path is stored. Swap the
// write target for S3 and the rest is unchanged.

import { promises as fs } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { db, save, UPLOAD_DIR } from '../store.js';
import { isOpen, getForum } from './forumService.js';

const REACTIONS = ['heart', 'clap', 'fire'];

async function writeImage(dataUrl) {
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/.exec(dataUrl || '');
  if (!match) throw new Error('Invalid image data');
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const fileName = `${Date.now()}_${randomUUID().slice(0, 8)}.${ext}`;
  await fs.writeFile(path.join(UPLOAD_DIR, fileName), Buffer.from(match[2], 'base64'));
  return `/uploads/${fileName}`;
}

/**
 * Share one captured image to one or more forums. Re-validates eligibility on the
 * server (never trust the client): you must own the forum and it must be open now.
 */
export async function createMoment(user, { forumIds, image, caption }, now = new Date()) {
  if (!Array.isArray(forumIds) || forumIds.length === 0) throw new Error('Pick at least one open forum');

  const accepted = [];
  const rejected = [];
  for (const id of forumIds) {
    const forum = getForum(id);
    if (forum && user.forumIds.includes(id) && isOpen(forum, now)) accepted.push(forum);
    else rejected.push(id);
  }
  if (accepted.length === 0) throw new Error('None of those forums are open to you right now');

  const imagePath = await writeImage(image);
  const created = accepted.map((forum) => {
    const moment = {
      id: randomUUID(),
      userId: user.id,
      forumId: forum.id,
      imagePath,
      caption: (caption || '').slice(0, 240),
      createdAt: now.toISOString(),
      reactions: { heart: [], clap: [], fire: [] },
    };
    db().moments.unshift(moment);
    return moment;
  });

  await save();
  return { created, rejected };
}

function hydrate(moment) {
  const author = db().users.find((u) => u.id === moment.userId);
  const forum = getForum(moment.forumId);
  const counts = Object.fromEntries(REACTIONS.map((r) => [r, (moment.reactions[r] || []).length]));
  return {
    ...moment,
    author: author ? { id: author.id, name: author.name, avatar: author.avatar, team: author.team } : null,
    forumName: forum?.name,
    forumColor: forum?.color,
    reactionCounts: counts,
  };
}

export function listMoments({ forumId, userId } = {}) {
  return db()
    .moments.filter((m) => (forumId ? m.forumId === forumId : true) && (userId ? m.userId === userId : true))
    .map(hydrate);
}

export async function react(momentId, userId, reaction) {
  if (!REACTIONS.includes(reaction)) throw new Error('Unknown reaction');
  const moment = db().moments.find((m) => m.id === momentId);
  if (!moment) throw new Error('Moment not found');
  const list = moment.reactions[reaction];
  const idx = list.indexOf(userId);
  if (idx === -1) list.push(userId);
  else list.splice(idx, 1); // toggle off
  await save();
  return hydrate(moment);
}
