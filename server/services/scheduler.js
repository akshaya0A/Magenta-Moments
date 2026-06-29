// The "moment clock": decides when a user's random daily nudge fires.
// In production this would schedule 1–3 unpredictable times across the workday
// and deliver via push. For the prototype we compute a near-future moment so the
// experience is demoable, plus an explicit manual trigger.

import { config } from '../config.js';
import { db, save } from '../store.js';

function randMinutes(min, max) {
  return Math.floor(min + Math.random() * (max - min));
}

/** Ensure the user has a scheduled upcoming moment; create one if missing. */
export function ensurePrompt(user) {
  const existing = db().prompts[user.id];
  const now = Date.now();
  if (existing && new Date(existing.expiresAt).getTime() > now) return existing;

  const delay = randMinutes(config.prompt.demoNextMomentMinMinutes, config.prompt.demoNextMomentMaxMinutes);
  const scheduledAt = new Date(now + delay * 60_000);
  const prompt = {
    userId: user.id,
    scheduledAt: scheduledAt.toISOString(),
    expiresAt: new Date(scheduledAt.getTime() + config.prompt.windowMinutes * 60_000).toISOString(),
    status: 'scheduled',
  };
  db().prompts[user.id] = prompt;
  return prompt;
}

/** Current state of a user's moment: active (capture now), scheduled, or none. */
export function promptStatus(user) {
  const prompt = ensurePrompt(user);
  const now = Date.now();
  const fires = new Date(prompt.scheduledAt).getTime();
  const expires = new Date(prompt.expiresAt).getTime();

  let phase = 'scheduled';
  if (now >= fires && now < expires) phase = 'active';
  else if (now >= expires) phase = 'expired';

  return {
    phase,
    scheduledAt: prompt.scheduledAt,
    expiresAt: prompt.expiresAt,
    secondsUntil: Math.max(0, Math.round((fires - now) / 1000)),
  };
}

/** Demo affordance: fire a moment right now. */
export async function triggerNow(user) {
  const now = Date.now();
  db().prompts[user.id] = {
    userId: user.id,
    scheduledAt: new Date(now).toISOString(),
    expiresAt: new Date(now + config.prompt.windowMinutes * 60_000).toISOString(),
    status: 'active',
  };
  await save();
  return promptStatus(user);
}

/** After a moment is shared/skipped, schedule the next one. */
export async function consumePrompt(user) {
  delete db().prompts[user.id];
  ensurePrompt(user);
  await save();
}
