// The heart of the app: forum windows and the eligibility engine.
// These functions are pure given (forum, user, now) — easy to reason about and test.

import { db } from '../store.js';

/** Is `forum` currently open? A forum opens when the local hour is inside its window. */
export function isOpen(forum, now = new Date()) {
  const hour = now.getHours() + now.getMinutes() / 60;
  const { startHour, endHour } = forum.window;
  return hour >= startHour && hour < endHour;
}

/** Human-friendly "07:00–10:00" label for a forum window. */
export function windowLabel(forum) {
  const fmt = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
  return `${fmt(forum.window.startHour)}–${fmt(forum.window.endHour)}`;
}

/** Decorate a forum with computed, client-facing fields for a given user. */
export function decorate(forum, user, now = new Date()) {
  return {
    ...forum,
    isOpen: isOpen(forum, now),
    windowLabel: windowLabel(forum),
    isMember: user ? user.forumIds.includes(forum.id) : false,
    memberCount: db().users.filter((u) => u.forumIds.includes(forum.id)).length,
  };
}

export function listForums(user, now = new Date()) {
  return db().forums.map((f) => decorate(f, user, now));
}

/**
 * The eligibility engine. At capture time, you may only share a moment to forums
 * that are BOTH yours AND open right now. This is what makes "sometimes you can
 * share with one forum but not the other" true.
 */
export function eligibleForums(user, now = new Date()) {
  return db()
    .forums.filter((f) => user.forumIds.includes(f.id) && isOpen(f, now))
    .map((f) => decorate(f, user, now));
}

export function getForum(id) {
  return db().forums.find((f) => f.id === id) || null;
}

export function joinForum(user, forumId) {
  if (!getForum(forumId)) return false;
  if (!user.forumIds.includes(forumId)) user.forumIds.push(forumId);
  return true;
}

export function leaveForum(user, forumId) {
  user.forumIds = user.forumIds.filter((id) => id !== forumId);
  return true;
}
