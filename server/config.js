// Central configuration: tuning knobs, brand values, and the seed of forums &
// users. Kept in one place so the "what" (data/policy) is separate from the
// "how" (services). Swap this out per-environment without touching logic.

const port = process.env.PORT || 3000;

export const config = {
  port,

  // Microsoft Entra ID (Azure AD) single sign-on. When tenantId + clientId +
  // clientSecret are all set, the app runs real Entra OIDC; otherwise it falls
  // back to a clearly-labeled local "dev login" so the prototype still runs.
  // MFA (Microsoft Authenticator) is enforced by T-Mobile's Entra Conditional
  // Access policy — the app only requires a successful tenant sign-in and a
  // matching email domain. See .env.example and README for setup.
  auth: {
    tenantId: process.env.AZURE_TENANT_ID || '',
    clientId: process.env.AZURE_CLIENT_ID || '',
    clientSecret: process.env.AZURE_CLIENT_SECRET || '',
    redirectUri: process.env.AZURE_REDIRECT_URI || `http://localhost:${port}/auth/redirect`,
    // Only employees on this email domain may sign in (defense in depth on top
    // of single-tenant restriction).
    allowedDomain: process.env.ALLOWED_EMAIL_DOMAIN || 't-mobile.com',
    sessionSecret: process.env.SESSION_SECRET || 'dev-insecure-secret-change-me',
  },

  // The "moment clock" — how the random daily nudge behaves.
  prompt: {
    // How long a triggered moment stays actionable before it expires (minutes).
    windowMinutes: 90,
    // For the live demo: minimum/maximum minutes from "now" to the next auto
    // moment, so reviewers don't wait hours. Real product would schedule 1–3
    // unpredictable times across the workday.
    demoNextMomentMinMinutes: 1,
    demoNextMomentMaxMinutes: 8,
  },
};

// T-Mobile brand tokens (mirrored in CSS for the client).
export const brand = {
  magenta: '#E20074',
  magentaDark: '#A4006A',
  ink: '#1A1A1A',
  open: '#00A37A',
  closed: '#9AA0A6',
};

// Each forum maps to a real T-Mobile value and owns a daily "share window".
// Windows are in 24h local time [startHour, endHour). A forum is OPEN when the
// current hour falls inside its window.
export const seedForums = [
  {
    id: 'sunrise',
    name: 'Sunrise Standups',
    value: 'Team of Experts',
    blurb: 'Kick off the day together — desks, commutes, coffee, and good mornings.',
    window: { startHour: 7, endHour: 10 },
    color: '#E20074',
  },
  {
    id: 'magenta',
    name: 'Magenta Moments',
    value: 'Be Bold · Be Authentic',
    blurb: 'The bold, the candid, the un-corporate. Show the real you at work.',
    window: { startHour: 10, endHour: 12 },
    color: '#E20074',
  },
  {
    id: 'lunch',
    name: 'Lunch & Learn',
    value: 'Stay Curious',
    blurb: 'Midday breaks, what you are learning, what is on your plate (literally).',
    window: { startHour: 11, endHour: 14 },
    color: '#A4006A',
  },
  {
    id: 'giveback',
    name: 'Give Back',
    value: 'Changing the world for good',
    blurb: 'Volunteering, community, and the small good deeds of the afternoon.',
    window: { startHour: 14, endHour: 17 },
    color: '#6C2BD9',
  },
  {
    id: 'afterhours',
    name: 'After Hours',
    value: 'Stay Connected',
    blurb: 'Wind-down, hobbies, and life outside the headset. Connection beyond work.',
    window: { startHour: 17, endHour: 22 },
    color: '#1A1A1A',
  },
];

export const seedUsers = [
  { id: 'u_alex', name: 'Alex Rivera', email: 'alex.rivera@t-mobile.com', team: 'Retail · Seattle', avatar: 'AR', forumIds: ['sunrise', 'magenta', 'afterhours'] },
  { id: 'u_jordan', name: 'Jordan Lee', email: 'jordan.lee@t-mobile.com', team: 'Care · Remote', avatar: 'JL', forumIds: ['magenta', 'lunch', 'giveback'] },
  { id: 'u_sam', name: 'Sam Okafor', email: 'sam.okafor@t-mobile.com', team: 'Engineering · Bellevue', avatar: 'SO', forumIds: ['sunrise', 'lunch', 'giveback', 'afterhours'] },
];
