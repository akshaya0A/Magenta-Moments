// Thin fetch wrapper. Identity now comes from the signed-in Entra session cookie
// (sent automatically on same-origin requests) — no client-supplied user id.

async function req(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const auth = {
  mode: () => req('GET', '/auth/mode'),
  me: () => req('GET', '/auth/me'),
  devLogin: (email, name) => req('POST', '/auth/dev-login', { email, name }),
  logout: () => req('POST', '/auth/logout'),
};

export const api = {
  me: () => req('GET', '/api/me'),
  forums: () => req('GET', '/api/forums'),
  eligibleForums: () => req('GET', '/api/forums/eligible'),
  joinForum: (id) => req('POST', `/api/forums/${id}/join`),
  leaveForum: (id) => req('POST', `/api/forums/${id}/leave`),
  prompt: () => req('GET', '/api/prompt'),
  triggerPrompt: () => req('POST', '/api/prompt/trigger'),
  skipPrompt: () => req('POST', '/api/prompt/skip'),
  moments: (q = '') => req('GET', `/api/moments${q}`),
  createMoment: (payload) => req('POST', '/api/moments', payload),
  react: (id, reaction) => req('POST', `/api/moments/${id}/react`, { reaction }),
};
