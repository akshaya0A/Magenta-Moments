// Authentication: Microsoft Entra ID (Azure AD) OIDC for T-Mobile employees.
//
// Real mode ("entra"): Authorization Code flow with PKCE against the T-Mobile
// tenant. Microsoft Authenticator MFA is enforced by Entra Conditional Access —
// this app only requires a successful sign-in and verifies the email domain.
//
// Fallback mode ("dev"): when Entra env vars are absent, a clearly-labeled local
// login is used so the prototype runs without a real Azure tenant. It still
// enforces the @t-mobile.com domain rule.

import { Router } from 'express';
import session from 'express-session';
import { ConfidentialClientApplication, CryptoProvider } from '@azure/msal-node';
import { config } from './config.js';
import { getById, findOrCreateByEmail } from './services/userService.js';

const a = config.auth;
const SCOPES = ['openid', 'profile', 'email', 'User.Read'];

export const authMode = a.tenantId && a.clientId && a.clientSecret ? 'entra' : 'dev';

const msal = authMode === 'entra'
  ? new ConfidentialClientApplication({
      auth: {
        clientId: a.clientId,
        authority: `https://login.microsoftonline.com/${a.tenantId}`,
        clientSecret: a.clientSecret,
      },
    })
  : null;
const crypto = new CryptoProvider();

const domainOk = (email) => !!email && email.toLowerCase().endsWith('@' + a.allowedDomain.toLowerCase());

// --- middleware ----------------------------------------------------------
export function sessionMiddleware() {
  return session({
    secret: a.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 8 * 60 * 60 * 1000, // a workday
    },
  });
}

/** Gate API routes: loads the fresh user record for the session, or 401s. */
export function requireAuth(req, res, next) {
  const user = req.session?.userId ? getById(req.session.userId) : null;
  if (!user) return res.status(401).json({ error: 'Not authenticated' });
  req.user = user;
  next();
}

function errorPage(message) {
  return `<!doctype html><meta charset="utf-8"><title>Sign-in blocked</title>
    <body style="font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0;background:#F6F4F7;color:#1A1A1A;text-align:center">
    <div><div style="font-size:48px">🧡</div>
    <h2 style="color:#E20074">Can't sign you in</h2>
    <p style="color:#6B6470;max-width:380px">${message}</p>
    <a href="/" style="color:#E20074;font-weight:700">Back to Magenta Moments</a></div></body>`;
}

// --- routes --------------------------------------------------------------
export const authRoutes = Router();

authRoutes.get('/mode', (req, res) => res.json({ mode: authMode, domain: a.allowedDomain }));

authRoutes.get('/me', (req, res) => {
  const user = req.session?.userId ? getById(req.session.userId) : null;
  if (!user) return res.status(401).json({ error: 'Not authenticated' });
  res.json(user);
});

authRoutes.post('/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));

// Entra: kick off the Authorization Code + PKCE flow.
authRoutes.get('/login', async (req, res) => {
  if (authMode === 'dev') return res.redirect('/');
  try {
    const { verifier, challenge } = await crypto.generatePkceCodes();
    req.session.pkceVerifier = verifier;
    req.session.authState = crypto.createNewGuid();
    const url = await msal.getAuthCodeUrl({
      scopes: SCOPES,
      redirectUri: a.redirectUri,
      codeChallenge: challenge,
      codeChallengeMethod: 'S256',
      state: req.session.authState,
      prompt: 'select_account',
    });
    res.redirect(url);
  } catch (e) {
    res.status(500).send(errorPage(e.message));
  }
});

// Entra: handle the redirect, exchange the code, verify the employee.
authRoutes.get('/redirect', async (req, res) => {
  try {
    if (!req.query.code || req.query.state !== req.session.authState) throw new Error('Invalid sign-in state. Please try again.');
    const result = await msal.acquireTokenByCode({
      code: req.query.code,
      scopes: SCOPES,
      redirectUri: a.redirectUri,
      codeVerifier: req.session.pkceVerifier,
    });
    const claims = result.idTokenClaims || {};
    const email = (claims.preferred_username || claims.email || '').toLowerCase();
    const name = claims.name || email.split('@')[0];

    if (!domainOk(email)) {
      return req.session.destroy(() =>
        res.status(403).send(errorPage(`Access is limited to @${a.allowedDomain} accounts. You signed in as ${email || 'an unknown account'}.`))
      );
    }
    const user = await findOrCreateByEmail(email, name);
    delete req.session.pkceVerifier;
    delete req.session.authState;
    req.session.userId = user.id;
    res.redirect('/');
  } catch (e) {
    res.status(400).send(errorPage(e.message));
  }
});

// Dev fallback only: provision/sign in from a typed @t-mobile.com email.
authRoutes.post('/dev-login', async (req, res) => {
  if (authMode !== 'dev') return res.status(404).json({ error: 'Dev login is disabled' });
  const email = (req.body.email || '').trim().toLowerCase();
  if (!domainOk(email)) return res.status(403).json({ error: `Use a @${a.allowedDomain} email address.` });
  const user = await findOrCreateByEmail(email, (req.body.name || '').trim());
  req.session.userId = user.id;
  res.json(user);
});
