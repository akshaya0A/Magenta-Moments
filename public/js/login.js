// Full-screen sign-in gate. In Entra mode it shows the real "Sign in with
// Microsoft" button (which kicks off OIDC + Authenticator MFA). In dev mode it
// shows a clearly-labeled local login that still enforces the @t-mobile.com rule.

import { auth } from './api.js';
import { toast } from './ui.js';

export async function renderLogin(onSignedIn) {
  const app = document.getElementById('app');
  const { mode, domain } = await auth.mode().catch(() => ({ mode: 'dev', domain: 't-mobile.com' }));

  app.innerHTML = `
    <div class="login">
      <div class="login-card">
        <div class="login-brand"><span class="dot"></span> Magenta Moments</div>
        <h1>Welcome, T-Mobile.</h1>
        <p class="login-sub">Sign in with your T-Mobile account to share and see your team's candid moments. Access is limited to <strong>@${domain}</strong> employees.</p>

        <a class="ms-btn" href="/auth/login">
          <span class="ms-logo"><i></i><i></i><i></i><i></i></span>
          Sign in with Microsoft
        </a>
        <p class="mfa-note">🔒 Protected by Microsoft Authenticator multi-factor authentication.</p>

        ${mode === 'dev' ? `
          <div class="dev-box">
            <div class="dev-tag">DEV MODE — Entra SSO not configured</div>
            <p>No Azure tenant is wired up locally, so use a test sign-in. Set the <code>AZURE_*</code> env vars to enable real Microsoft sign-in.</p>
            <input id="dev-email" type="email" placeholder="you@${domain}" />
            <input id="dev-name" type="text" placeholder="Display name (optional)" />
            <button class="btn" id="dev-go">Continue</button>
          </div>` : ''}
      </div>
    </div>`;

  if (mode === 'dev') {
    const go = async () => {
      const email = document.getElementById('dev-email').value;
      const name = document.getElementById('dev-name').value;
      try {
        await auth.devLogin(email, name);
        onSignedIn();
      } catch (e) { toast(e.message); }
    };
    document.getElementById('dev-go').onclick = go;
    document.getElementById('dev-email').addEventListener('keydown', (e) => e.key === 'Enter' && go());
  }
}
