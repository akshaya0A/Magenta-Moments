// HTTP layer. Thin controllers: parse the request, call a service, send JSON.
// No business rules live here.

import { Router } from 'express';
import { save } from '../store.js';
import { requireAuth } from '../auth.js';
import * as forums from '../services/forumService.js';
import * as memories from '../services/memoryService.js';
import * as scheduler from '../services/scheduler.js';

export const api = Router();

// Every API route requires an authenticated T-Mobile employee. `req.user` is the
// fresh record loaded from the verified session by requireAuth.
api.use(requireAuth);

const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => res.status(400).json({ error: e.message }));

// --- Current user --------------------------------------------------------
api.get('/me', (req, res) => res.json(req.user));

// --- Forums --------------------------------------------------------------
api.get('/forums', (req, res) => res.json(forums.listForums(req.user)));
api.get('/forums/eligible', (req, res) => res.json(forums.eligibleForums(req.user)));
api.post('/forums/:id/join', wrap(async (req, res) => {
  forums.joinForum(req.user, req.params.id);
  await save();
  res.json(forums.listForums(req.user));
}));
api.post('/forums/:id/leave', wrap(async (req, res) => {
  forums.leaveForum(req.user, req.params.id);
  await save();
  res.json(forums.listForums(req.user));
}));

// --- The moment clock ----------------------------------------------------
api.get('/prompt', (req, res) => res.json(scheduler.promptStatus(req.user)));
api.post('/prompt/trigger', wrap(async (req, res) => res.json(await scheduler.triggerNow(req.user))));
api.post('/prompt/skip', wrap(async (req, res) => {
  await scheduler.consumePrompt(req.user);
  res.json(scheduler.promptStatus(req.user));
}));

// --- Moments (the album) -------------------------------------------------
api.get('/moments', (req, res) =>
  res.json(memories.listMoments({ forumId: req.query.forumId, userId: req.query.mine ? req.user.id : undefined }))
);
api.post('/moments', wrap(async (req, res) => {
  const result = await memories.createMoment(req.user, req.body);
  await scheduler.consumePrompt(req.user);
  res.status(201).json(result);
}));
api.post('/moments/:id/react', wrap(async (req, res) =>
  res.json(await memories.react(req.params.id, req.user.id, req.body.reaction))
));
