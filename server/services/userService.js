// User lookup + just-in-time provisioning. When an employee signs in through
// Entra for the first time, we create their record from the verified token
// claims (never from anything the client typed). New hires auto-join the
// "Magenta Moments" forum so they can participate on day one.

import { db, save } from '../store.js';

export function getById(id) {
  return db().users.find((u) => u.id === id) || null;
}

export function findByEmail(email) {
  const e = (email || '').toLowerCase();
  return db().users.find((u) => (u.email || '').toLowerCase() === e) || null;
}

function initialsFrom(name, email) {
  const source = (name || email.split('@')[0]).split(/[ ._-]+/).filter(Boolean);
  return (source.slice(0, 2).map((s) => s[0].toUpperCase()).join('') || 'TM');
}

function uniqueId(base) {
  let id = base;
  let n = 1;
  while (getById(id)) id = `${base}_${++n}`;
  return id;
}

/** Find an employee by their verified email, or provision them on first sign-in. */
export async function findOrCreateByEmail(email, name) {
  const existing = findByEmail(email);
  if (existing) return existing;

  const local = email.split('@')[0];
  const user = {
    id: uniqueId('u_' + local.replace(/[^a-z0-9]/gi, '').toLowerCase()),
    name: name || local.replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    email: email.toLowerCase(),
    team: 'T-Mobile',
    avatar: initialsFrom(name, email),
    forumIds: ['magenta'],
  };
  db().users.push(user);
  await save();
  return user;
}
