// JSON-file persistence. Intentionally dumb: it only loads, saves, and hands out
// references. All rules live in the services. Swap this file for a Postgres /
// DynamoDB adapter and nothing else has to change.

import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { seedForums, seedUsers } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

let state = null;

async function ensureDirs() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
}

function freshState() {
  // Deep-clone seeds so runtime mutations never touch config.
  return {
    users: structuredClone(seedUsers),
    forums: structuredClone(seedForums),
    moments: [],
    prompts: {}, // userId -> { scheduledAt, expiresAt, status }
  };
}

export async function load() {
  await ensureDirs();
  try {
    const raw = await fs.readFile(DB_PATH, 'utf8');
    state = JSON.parse(raw);
  } catch {
    state = freshState();
    await save();
  }
  return state;
}

export async function save() {
  await fs.writeFile(DB_PATH, JSON.stringify(state, null, 2));
}

export function db() {
  if (!state) throw new Error('Store not loaded — call load() first.');
  return state;
}
