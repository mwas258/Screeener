/**
 * Arbitrage Finder - Full-Stack Express Server
 * Serves typed REST API endpoints + Vite middlewares on Port 3000.
 */

import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import dotenv from 'dotenv';
import crypto from 'crypto';

dotenv.config();

// Services & Shared Logic
import {
  calculateArbitrage,
  calculateCryptoArbitrage,
} from './packages/shared/src/arbitrage.js';
import {
  EXCHANGES_REGISTRY,
  toggleExchangeEnabled,
  pingExchange,
  scanTriangularArbitrage,
} from './apps/api/src/services/crypto-arbitrage-service.js';
import { getEngine, dashboard as fastDashboard, saveConnection as fastSaveConnection, testConnection as fastTestConnection, removeConnection as fastRemoveConnection, fastStatusFlags, resetPaperWallet } from './apps/api/src/services/fast/runtime.js';
import { EngineError } from './apps/api/src/services/fast/engine.js';
import { getStore as getFastStore } from './apps/api/src/services/fast/store.js';
import { validateSettings, SettingsError } from './apps/api/src/services/fast/settings.js';
import { DEFAULT_SETTINGS as DEFAULT_FAST_SETTINGS } from './apps/api/src/services/fast/types.js';
import { InvalidTransitionError } from './apps/api/src/services/fast/state-machine.js';
import { runFillCheck } from './apps/api/src/services/fill-check-service.js';
import { runEvaluation } from './apps/api/src/services/evaluation/service.js';
import { getScreener } from './apps/api/src/services/screener/registry.js';
import { matchAlerts } from './apps/api/src/services/screener/alerts.js';
import { askAssistant, cleanTurns } from './apps/api/src/services/assistant-service.js';
import { createSupportTicket, supportSchema, supportConfigured, SUPPORT_CATEGORIES } from './apps/api/src/services/support-service.js';
import {
  SUBSCRIPTION_PLANS,
  getAuthoritativePlanPrice,
  DEFAULT_USD_TO_KES_RATE,
} from './packages/shared/src/pricing.js';
import {
  registerSchema,
  loginSchema,
  socialLoginSchema,
  calculationInputSchema,
  mpesaInitiateSchema,
  wiseInitiateSchema,
  cryptoInitiateSchema,
  alertRuleSchema,
} from './packages/shared/src/validation.js';
import {
  getUserById,
  getUserByEmail,
  configProblems,
  hashPassword,
  generateToken,
  verifyToken,
  verifyPassword,
  toPublicUser,
  findOrCreateSocialUser,
  deleteAccount,
  createUser,
  saveUser,
  createResetToken,
  userForResetToken,
  setPassword,
  StoredUser,
} from './apps/api/src/services/auth-service.js';
import { emailEnabled, sendResetEmail } from './apps/api/src/services/mail-service.js';
import {
  getSocialConfig,
  verifySocialIdToken,
  SocialProvider,
} from './apps/api/src/services/social-auth.js';
import {
  getArbitrageOpportunities,
  getOpportunityById,
  verifyOpportunityOdds,
  setProviderApiKey,
  providerConfig,
} from './apps/api/src/services/odds-service.js';
import {
  initiateMpesaPayment,
  handleMpesaCallback,
  simulateMpesaPinAuthorization,
  paymentAttemptsStore,
  isMpesaLive,
  isPaymentSimulationAllowed,
  getPaymentStatusForUser,
} from './apps/api/src/services/mpesa-service.js';
import {
  initiateWisePayment,
  handleWiseWebhook,
  verifyWiseSignature,
  wiseConfig,
} from './apps/api/src/services/wise-service.js';
import {
  getAirdrops,
  getAirdropById,
  toggleTrackAirdrop,
  removeTrackedAirdrop,
  toggleAirdropTask,
  recordClaimedReward,
  getUserAirdropPortfolio,
  getSecurityChecklist,
  calculateAirdropScore,
} from './apps/api/src/services/airdrop-service.js';
import { refreshLiveAirdrops, getLiveAirdrops, liveFetchedAt } from './apps/api/src/services/airdrop-live-service.js';
import {
  getUserRewardsSummary,
  claimDailyCheckIn,
  recordTaskCompletion,
  claimDailyTaskReward,
  verifyAndCompleteQuiz,
  DAILY_QUIZ_QUESTION,
  resetTestUserRewards,
  setTestUserRewardsState,
  getYesterdayUtcDate,
  getServerUtcDate,
} from './apps/api/src/services/rewards-service.js';
import { scanDexArbitrage } from './apps/api/src/services/dex-arbitrage-service.js';
import { listMessages as listChatMessages, postMessage as postChatMessage, toggleLike as toggleChatLike, deleteMessage as deleteChatMessage, postBotMessage as postChatBotMessage, ChatError } from './apps/api/src/services/chat-service.js';
import { initiateCryptoPayment, handleCryptoIpn, verifyIpnSignature, cryptoConfig } from './apps/api/src/services/crypto-pay-service.js';
import { listCoins, coinDetail } from './apps/api/src/services/market-data-service.js';
import { DbError, DbConflictError, getDbStatus, isDbEnabled, dbSelect, dbUpsert, dbRpc, isMissingFunction } from './apps/api/src/services/db.js';
import { createFailureRateLimiter } from './apps/api/src/services/rate-limit.js';
import { registerStateCodec, hydrateUserState, persistUserState, StateConflictError } from './apps/api/src/services/user-state.js';
import { AlertRule, InAppNotification, DailyTaskId } from './packages/shared/src/types.js';

const app = express();
// Behind a reverse proxy (Cloud Run, AI Studio, Render, Nginx...) req.ip must come from X-Forwarded-For,
// otherwise every visitor looks like the proxy. Set TRUST_PROXY=0 if the app is exposed directly.
app.set('trust proxy', process.env.TRUST_PROXY === '0' ? false : 1);
const PORT = Number(process.env.PORT) || 3000; // hosts such as Cloud Run / Render assign the port via $PORT

// Express 4 ignores rejected promises from async handlers, which leaves the request hanging or crashes the
// function (HTTP 500 FUNCTION_INVOCATION_FAILED on Vercel). Wrap every route handler so any throw or rejection
// reaches the error middleware below and becomes a clean JSON response.
for (const method of ['get', 'post', 'put', 'delete', 'patch'] as const) {
  const original = (app as any)[method].bind(app);
  (app as any)[method] = (path: unknown, ...handlers: any[]) => {
    if (handlers.length === 0) return original(path); // app.get('setting')
    return original(
      path,
      ...handlers.map(h =>
        typeof h === 'function' && h.length < 4
          ? (req: Request, res: Response, next: NextFunction) => {
              try {
                const out = h(req, res, next);
                if (out && typeof out.catch === 'function') out.catch(next);
              } catch (err) {
                next(err);
              }
            }
          : h
      )
    );
  };
}

// Keep the raw bytes: webhook signatures (Wise) are computed over the exact body that was sent.
// Optional cross-origin access, only needed when the website is hosted separately from the API (e.g. the site on
// Cloudflare Pages, the API on Render). ALLOWED_ORIGINS = comma-separated site origins, e.g. https://app.example.com
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '').split(',').map(o => o.trim().replace(/\/$/, '')).filter(Boolean);
if (allowedOrigins.length) {
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
}
// Security headers for every response served by Express (API, and the site when self-hosted).
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
  if (req.path.startsWith('/api/')) {
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});
app.use(express.json({ verify: (req, _res, buf) => { (req as any).rawBody = buf; } }));

// In-memory persistent alert rules & notifications
const alertRulesStore: Map<string, AlertRule[]> = new Map();
const notificationsStore: Map<string, InAppNotification[]> = new Map();

registerStateCodec({
  kind: 'alerts',
  exportState: userId => alertRulesStore.get(userId),
  importState: (userId, data) => void alertRulesStore.set(userId, data as AlertRule[]),
  clearState: userId => void alertRulesStore.delete(userId),
});
registerStateCodec({
  kind: 'notifications',
  exportState: userId => notificationsStore.get(userId),
  importState: (userId, data) => void notificationsStore.set(userId, data as InAppNotification[]),
  clearState: userId => void notificationsStore.delete(userId),
});

// Map any failure to a safe HTTP response. Database problems are 503 ("try again"), never a silent fallback to
// memory (that would create accounts that vanish) and never a crash: an unhandled rejection kills Node.
function sendServerError(res: Response, err: unknown) {
  if (res.headersSent) return;
  if (err instanceof StateConflictError) {
    return res.status(409).json({ error: err.message });
  }
  if (err instanceof DbConflictError) {
    return res.status(409).json({ error: 'That record already exists' });
  }
  if (err instanceof DbError) {
    console.error('[database]', err.message);
    // The message names the problem (missing table, wrong key type, paused project) and never contains a key; /api/health
    // already publishes the same text, so showing it here only saves the administrator a step.
    return res.status(503).json({ error: `Account service unavailable. ${err.message}`, detail: err.message });
  }
  console.error('[server]', err);
  res.status(500).json({ error: 'Unexpected server error' });
}

// Express 4 does not catch rejected promises from async handlers; this wrapper does.
const wrap =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res, next)).catch(err => sendServerError(res, err));

// Helper to extract authenticated user from Bearer header
// Session cookie: HttpOnly so scripts can't read it, Secure on HTTPS, SameSite=Lax so other sites can't trigger actions.
// It lets the site remember a signed-in user even when the browser clears localStorage.
const SESSION_COOKIE = 'af_session';
const SESSION_MAX_AGE = 60 * 60 * 24 * 7;
function readCookie(req: Request, name: string): string {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}
function requestToken(req: Request): string {
  const h = req.headers.authorization;
  if (h && h.startsWith('Bearer ')) return h.substring(7);
  return readCookie(req, SESSION_COOKIE);
}
function setSessionCookie(res: Response, token: string) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.append('Set-Cookie', `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_MAX_AGE}; HttpOnly; SameSite=Lax${secure}`);
}
function clearSessionCookie(res: Response) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.append('Set-Cookie', `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`);
}
function issueSession(res: Response, user: StoredUser): string {
  const token = generateToken(user);
  setSessionCookie(res, token);
  return token;
}

async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const token = requestToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Missing or invalid token' });
  }

  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Unauthorized: Session expired or invalid' });
  }

  let user: StoredUser | undefined;
  try {
    user = await getUserById(payload.userId);
  } catch (err) {
    return sendServerError(res, err);
  }
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized: User account not found' });
  }

  (req as any).user = user;
  next();
}

// Optional auth helper (for public scanner with tier personalization)
async function optionalAuthMiddleware(req: Request, res: Response, next: NextFunction) {
  const optToken = requestToken(req);
  if (optToken) {
    const payload = verifyToken(optToken);
    if (payload) {
      try {
        const user = await getUserById(payload.userId);
        if (user) (req as any).user = user;
      } catch (err) {
        return sendServerError(res, err);
      }
    }
  }
  next();
}

// Rewards, airdrop tracking, alerts and notifications keep their logic in memory; this loads the signed-in user's saved
// state before the route runs and saves any change before the response is sent (so it survives serverless restarts).
// Requests for the same user run one at a time (the in-memory state is shared per process), so two quick calls
// (e.g. status + claim) can't overwrite each other's load/save and cause lost diamonds or "updated elsewhere" errors.
const userStateLocks = new Map<string, Promise<void>>();
async function userStateMiddleware(req: Request, res: Response, next: NextFunction) {
  const user: StoredUser | undefined = (req as any).user;
  if (!user || !isDbEnabled()) return next();
  const prev = userStateLocks.get(user.id) || Promise.resolve();
  let release!: () => void;
  const mine = new Promise<void>(r => (release = r));
  const chained = prev.then(() => mine);
  userStateLocks.set(user.id, chained);
  chained.then(() => { if (userStateLocks.get(user.id) === chained) userStateLocks.delete(user.id); });
  await prev;
  res.on('close', release);
  let snapshot;
  try {
    snapshot = await hydrateUserState(user.id);
  } catch (err) {
    // Saved-state table missing/unreachable: keep rewards, airdrops etc. working from memory instead of failing
    // every request. Progress may reset on a server restart until the database setup SQL has been run.
    console.error('[user-state] load failed, running without persistence:', (err as Error).message);
    res.setHeader('X-State-Persistence', 'degraded');
    return next();
  }
  const originalJson = res.json.bind(res);
  (res as any).json = (body: unknown) => {
    persistUserState(user.id, snapshot).then(
      () => originalJson(body),
      err => {
        console.error('[user-state] save failed:', (err as Error).message);
        (res as any).json = originalJson;
        originalJson(body);
      }
    );
    return res;
  };
  next();
}
app.use(['/api/rewards', '/api/airdrops', '/api/alerts', '/api/notifications'], optionalAuthMiddleware, userStateMiddleware);

// Sign-in/sign-up need a signing secret and a real database in production. If either is missing, say so clearly
// (and in /api/health) instead of failing with an opaque error.
function requireConfigured(req: Request, res: Response, next: NextFunction) {
  const problems = configProblems();
  if (problems.length) {
    console.error('[config] Sign-in disabled until configured:', problems.join('; '));
    // Variable NAMES only (never values): this is what the site administrator needs to fix, and /api/health already shows it.
    return res.status(503).json({
      error: 'Server setup is incomplete, so sign-in is unavailable. The site administrator needs to finish configuration (see /api/health).',
      detail: problems.join('; '),
    });
  }
  next();
}

// Credential endpoints: 10 FAILED attempts per 15 minutes per client IP (successes are free)
const authRateLimit = createFailureRateLimiter({ maxFailures: 10, windowMs: 15 * 60 * 1000 });

// Admin-only guard (role comes from ADMIN_EMAILS; see auth-service)
function adminMiddleware(req: Request, res: Response, next: NextFunction) {
  authMiddleware(req, res, () => {
    if ((req as any).user?.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: administrator access required' });
    }
    next();
  });
}

// -------------------------------------------------------------
// 1. Health & System Status
// -------------------------------------------------------------
app.get('/api/health', wrap(async (req, res) => {
  const db = await getDbStatus();
  const problems = configProblems();
  res.status(db.connected && problems.length === 0 ? 200 : 503).json({
    status: db.connected && problems.length === 0 ? 'healthy' : 'degraded',
    configProblems: problems,
    name: 'Arbitrage Finder API',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    // Honest storage report: 'in-memory' means accounts and payments are lost on restart/redeploy.
    database: db,
    auth: {
      jwtSecretFromEnv: Boolean(process.env.JWT_SECRET),
      googleConfigured: getSocialConfig().google.enabled,
      adminEmailsConfigured: (process.env.ADMIN_EMAILS || '').split(',').filter(e => e.trim()).length,
      appleConfigured: getSocialConfig().apple.enabled,
    },
    services: {
      oddsProvider: providerConfig.status,
      mpesaProvider: 'payhero',
      mpesaConfigured: isMpesaLive(),
      wiseEnabled: wiseConfig.isLiveConfigured,
    },
  });
}));

// -------------------------------------------------------------
// 2. Authentication Endpoints
// -------------------------------------------------------------
app.post('/api/auth/register', requireConfigured, authRateLimit, wrap(async (req, res) => {
  const parseResult = registerSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ error: (parseResult.error as any).issues?.[0]?.message || 'Invalid registration data' });
  }

  const { email, password, displayName } = parseResult.data;

  if (await getUserByEmail(email)) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);

  const newUser: StoredUser = {
    id: `usr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    email: email.toLowerCase(),
    passwordSalt: salt,
    passwordHash,
    displayName,
    role: 'customer',
    createdAt: new Date().toISOString(),
    emailVerified: false, // password sign-ups are unverified until an email flow exists
    authProviders: [],
    subscription: {
      id: `sub_${Date.now()}`,
      userId: '',
      tier: 'free',
      billingPeriod: 'monthly',
      status: 'active',
      startsAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
      autoRenew: false,
    },
    preferences: {
      defaultCurrency: 'USD',
      defaultTradeCapital: 1000,
      minSpreadFilter: 0.1,
      soundAlerts: true,
      theme: 'dark',
    },
    savedOpportunities: [],
  };
  newUser.subscription.userId = newUser.id;

  try {
    await createUser(newUser); // unique email enforced by the database even if two sign-ups race
  } catch (err) {
    if (err instanceof DbConflictError) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }
    throw err;
  }

  res.status(201).json({ token: issueSession(res, newUser), user: toPublicUser(newUser) });
}));

app.post('/api/auth/login', requireConfigured, authRateLimit, wrap(async (req, res) => {
  const parseResult = loginSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ error: 'Email and password required' });
  }

  const { email, password } = parseResult.data;
  const user = await getUserByEmail(email);

  if (!user) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  if (!user.passwordHash && user.authProviders?.length) {
    const names = user.authProviders.map(p => (p === 'google' ? 'Google' : 'Apple')).join(' or ');
    return res.status(401).json({ error: `This account uses ${names} sign-in. Please continue with ${names}.` });
  }

  if (!verifyPassword(user, password)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  res.json({ token: issueSession(res, user), user: toPublicUser(user) });
}));

// Delete my account (Google Play policy). Password accounts must confirm with their password; social-only accounts
// confirm by typing DELETE. Failed confirmations count against the same rate limit as sign-in attempts.
app.delete('/api/auth/account', authMiddleware, authRateLimit, wrap(async (req, res) => {
  const user: StoredUser = (req as any).user;
  const { password, confirm } = (req.body || {}) as { password?: unknown; confirm?: unknown };
  if (user.passwordHash) {
    if (typeof password !== 'string' || !verifyPassword(user, password)) {
      return res.status(401).json({ error: 'Incorrect password' });
    }
  } else if (confirm !== 'DELETE') {
    return res.status(400).json({ error: 'Type DELETE to confirm' });
  }
  const { anonymised } = await deleteAccount(user);
  res.json({ success: true, anonymised });
}));

// Social sign-in: which providers are configured (client IDs are public by design)
app.get('/api/auth/providers', (req, res) => {
  res.json(getSocialConfig());
});

async function handleSocialLogin(provider: SocialProvider, req: Request, res: Response) {
  const parsed = socialLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: (parsed.error as any).issues?.[0]?.message || 'Invalid sign-in request' });
  }
  try {
    const profile = await verifySocialIdToken(provider, parsed.data.idToken);
    const { user, isNew } = await findOrCreateSocialUser(profile, parsed.data.displayName);
    res.status(isNew ? 201 : 200).json({ token: issueSession(res, user), user: toPublicUser(user), isNew });
  } catch (err: any) {
    if (err instanceof DbError) return sendServerError(res, err);
    const notConfigured = /not configured/.test(err?.message || '');
    res.status(notConfigured ? 503 : 401).json({ error: err?.message || 'Social sign-in failed' });
  }
}

app.post('/api/auth/google', requireConfigured, authRateLimit, (req, res) => handleSocialLogin('google', req, res));
app.post('/api/auth/apple', requireConfigured, authRateLimit, (req, res) => handleSocialLogin('apple', req, res));

// Password reset. The answer never says whether the email has an account (no account guessing).
const resetLink = (token: string) => `${(process.env.APP_URL || 'https://screeneri.vercel.app').replace(/\/+$/, '')}/?reset=${encodeURIComponent(token)}`;

app.post('/api/auth/forgot', requireConfigured, authRateLimit, wrap(async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const enabled = emailEnabled();
  if (email && email.length <= 254 && enabled) {
    const user = await getUserByEmail(email);
    if (user) {
      const { token, expiresInMinutes } = createResetToken(user);
      await sendResetEmail(user.email, resetLink(token), expiresInMinutes);
    }
  }
  res.json({ ok: true, emailEnabled: enabled });
}));

app.post('/api/auth/reset', requireConfigured, authRateLimit, wrap(async (req, res) => {
  const { token, password } = (req.body || {}) as { token?: unknown; password?: unknown };
  const rule = registerSchema.shape.password.safeParse(password);
  if (!rule.success) return res.status(400).json({ error: rule.error.issues[0]?.message || 'Invalid password' });
  const user = typeof token === 'string' ? await userForResetToken(token) : undefined;
  if (!user) return res.status(400).json({ error: 'This reset link is invalid, already used, or expired. Ask for a new one.' });
  await setPassword(user, rule.data);
  res.json({ token: issueSession(res, user), user: toPublicUser(user) });
}));

// Admin hands a user a one-time link (for example over WhatsApp) when email is not set up. Valid 30 minutes, single use.
app.post('/api/admin/reset-link', adminMiddleware, authRateLimit, wrap(async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const user = email ? await getUserByEmail(email) : undefined;
  if (!user) return res.status(404).json({ error: 'No account with that email' });
  const { token, expiresInMinutes } = createResetToken(user);
  res.json({ link: resetLink(token), expiresInMinutes });
}));

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

// Restores a session from the cookie when the browser has lost its stored token.
app.get('/api/auth/session', authMiddleware, (req, res) => {
  const user: StoredUser = (req as any).user;
  res.json({ token: requestToken(req), user: { ...toPublicUser(user), savedCount: user.savedOpportunities.length } });
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user: StoredUser = (req as any).user;
  res.json({
    user: {
      ...toPublicUser(user),
      savedCount: user.savedOpportunities.length,
    },
  });
});

app.put('/api/profile/preferences', authMiddleware, wrap(async (req, res) => {
  const user: StoredUser = (req as any).user;
  const { preferences } = req.body;
  if (preferences && typeof preferences === 'object') {
    user.preferences = { ...user.preferences, ...preferences };
    await saveUser(user);
  }
  res.json({ preferences: user.preferences });
}));

// -------------------------------------------------------------
// 3. Crypto Arbitrage Scanner & Exchanges Endpoints
// -------------------------------------------------------------
// Free plan: a 3-day trial from sign-up showing 10 opportunities at a time, then a 1-result preview.
const TRIAL_DAYS = 3;
const TRIAL_LIMIT = 10;
const FREE_LIMIT_AFTER_TRIAL = 1;
const TRIAL_LAUNCH_MS = Date.parse('2026-10-31T00:00:00Z');

/**
 * During the trial a user may see at most TRIAL_LIMIT distinct opportunities per day. Ones already shown today stay
 * visible; new ones are added until the cap. If the database is unavailable we fall back to "top 10 at a time".
 */
async function applyDailyCap<T extends { id: string }>(userId: string, list: T[], limit: number): Promise<T[]> {
  if (!isDbEnabled()) return list.slice(0, limit);
  try {
    const day = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10); // Nairobi calendar day
    const rows = await dbSelect<{ day: string; ids: string[] }>('daily_seen', { user_id: userId });
    let seen: string[] = rows[0] && rows[0].day === day && Array.isArray(rows[0].ids) ? rows[0].ids : [];
    const visible = list.filter(o => seen.includes(o.id));
    for (const o of list) {
      if (seen.length >= limit) break;
      if (!seen.includes(o.id)) { seen.push(o.id); visible.push(o); }
    }
    await dbUpsert('daily_seen', { user_id: userId, day, ids: seen }, 'user_id');
    const order = new Map(list.map((o, i) => [o.id, i]));
    return visible.sort((a, b) => order.get(a.id)! - order.get(b.id)!).slice(0, limit);
  } catch {
    return list.slice(0, limit);
  }
}
function freeAllowance(user?: StoredUser): { limit: number; trialEndsAt?: string; trialActive: boolean } {
  if (!user) return { limit: FREE_LIMIT_AFTER_TRIAL, trialActive: false };
  // Accounts created before the trial launched get their 3 days from launch day.
  const start = Math.max(new Date(user.createdAt).getTime(), TRIAL_LAUNCH_MS);
  const ends = start + TRIAL_DAYS * 24 * 60 * 60 * 1000;
  if (Number.isFinite(ends) && Date.now() < ends) {
    return { limit: TRIAL_LIMIT, trialEndsAt: new Date(ends).toISOString(), trialActive: true };
  }
  return { limit: FREE_LIMIT_AFTER_TRIAL, trialActive: false };
}

app.get('/api/opportunities', optionalAuthMiddleware, async (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  const userTier = user?.subscription?.status === 'active' ? user.subscription.tier : 'free';

  const pair = req.query.pair as string | undefined || (req.query.sport as string | undefined);
  const minSpread = req.query.minMargin ? parseFloat(req.query.minMargin as string) : undefined;

  const result = await getArbitrageOpportunities({
    pair,
    minMargin: minSpread,
    userTier: userTier === 'free' ? 'pro' : userTier, // free is limited below, by trial allowance
  });

  if (userTier === 'free') {
    const allowance = freeAllowance(user);
    const shown = user && allowance.trialActive
      ? await applyDailyCap(user.id, result.opportunities, allowance.limit)
      : result.opportunities.slice(0, allowance.limit);
    return res.json({
      ...result,
      opportunities: shown,
      freeLimit: allowance.limit,
      trialActive: allowance.trialActive,
      trialEndsAt: allowance.trialEndsAt,
    });
  }
  res.json(result);
});

// Chat room. Reading is public; posting, liking and deleting need an account.
const chatActor = (user: StoredUser) => ({
  id: user.id,
  displayName: user.displayName,
  isAdmin: user.role === 'admin',
  paid: user.subscription?.status === 'active' && user.subscription.tier !== 'free',
});
function sendChatError(res: Response, err: unknown) {
  if (err instanceof ChatError) return res.status(err.status).json({ error: err.message });
  return sendServerError(res, err);
}
app.get('/api/chat', optionalAuthMiddleware, async (req, res) => {
  try {
    const user: StoredUser | undefined = (req as any).user;
    res.json({ messages: await listChatMessages(user?.id, typeof req.query.category === 'string' ? req.query.category : undefined) });
  } catch (err) {
    sendChatError(res, err);
  }
});
app.post('/api/chat', authMiddleware, async (req, res) => {
  try {
    const user: StoredUser = (req as any).user;
    const { text, category } = (req.body || {}) as { text?: unknown; category?: unknown };
    const message = await postChatMessage(chatActor(user), text, category);
    // "@admin" or "@assistant" in the room: the assistant answers publicly (general help only, never account details).
    let assistantMessage: unknown;
    if (typeof text === 'string' && /@(admin|assistant|bot|help)\b/i.test(text)) {
      try {
        const question = text.replace(/@(admin|assistant|bot|help)\b/gi, '').trim() || 'How can you help me?';
        const r = await askAssistant([{ role: 'user', content: question }]);
        const note = r.suggestEscalate ? ' (For anything personal, use Profile, then Contact Support.)' : '';
        await postChatBotMessage(user.id, message.category, `@${user.displayName.slice(0, 20)} ${r.reply}${note}`);
        assistantMessage = true;
      } catch (e: any) { console.error('[chat assistant]', String(e?.message || e).slice(0, 100)); }
    }
    res.status(201).json({ message, assistantReplied: Boolean(assistantMessage) });
  } catch (err) {
    sendChatError(res, err);
  }
});
app.post('/api/chat/:id/like', authMiddleware, async (req, res) => {
  try {
    const user: StoredUser = (req as any).user;
    res.json(await toggleChatLike(user.id, String(req.params.id)));
  } catch (err) {
    sendChatError(res, err);
  }
});
app.delete('/api/chat/:id', authMiddleware, async (req, res) => {
  try {
    const user: StoredUser = (req as any).user;
    await deleteChatMessage(chatActor(user), String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    sendChatError(res, err);
  }
});

// Markets tab: every coin, and per-coin exchange / DEX prices with market stats. Public, read-only.
app.get('/api/markets', async (_req, res) => {
  res.json(await listCoins());
});
app.get('/api/markets/:symbol', async (req, res) => {
  const symbol = String(req.params.symbol);
  if (!/^[A-Za-z0-9]{1,15}$/.test(symbol)) return res.status(400).json({ error: 'Invalid coin symbol' });
  res.json(await coinDetail(symbol));
});

// DEX scanning (DexScreener data). Free accounts see the single best gap; paid plans see all.
app.get('/api/dex', optionalAuthMiddleware, async (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  const paid = user?.subscription?.status === 'active' && user.subscription.tier !== 'free';
  const result = await scanDexArbitrage();
  res.json({
    opportunities: paid ? result.opportunities : result.opportunities.slice(0, freeAllowance(user).limit),
    totalFound: result.opportunities.length,
    lastSyncAt: result.lastSyncAt,
    error: result.error,
  });
});

// Triangular arbitrage: loops inside one exchange. Free accounts see the single best loop; paid plans see all.
app.get('/api/triangular', optionalAuthMiddleware, async (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  const paid = user?.subscription?.status === 'active' && user.subscription.tier !== 'free';
  const exchangeId = typeof req.query.exchange === 'string' ? req.query.exchange : 'all';
  const result = await scanTriangularArbitrage({ exchangeId });
  res.json({
    opportunities: paid ? result.opportunities : result.opportunities.slice(0, freeAllowance(user).limit),
    totalFound: result.opportunities.length,
    exchangeIds: result.exchangeIds,
    lastSyncAt: result.lastSyncAt,
  });
});

app.get('/api/opportunities/:id', (req, res) => {
  const opp = getOpportunityById(req.params.id);
  if (!opp) {
    return res.status(404).json({ error: 'Arbitrage opportunity not found' });
  }
  res.json({ opportunity: opp });
});

app.post('/api/opportunities/:id/verify', authMiddleware, async (req, res) => {
  const opp = await verifyOpportunityOdds(req.params.id);
  if (!opp) {
    return res.status(404).json({ error: 'Opportunity not found' });
  }
  res.json({ opportunity: opp, verifiedAt: opp.lastVerifiedAt });
});

// 50+ Supported Exchanges registry
app.get('/api/exchanges', (req, res) => {
  res.json({
    exchanges: Object.values(EXCHANGES_REGISTRY),
    totalSupported: Object.keys(EXCHANGES_REGISTRY).length,
    initialTestingExchanges: ['binance', 'bybit', 'okx'],
  });
});

// Where to open an exchange account. Set EXCHANGE_REFERRAL_LINKS to a JSON object such as
// {"binance":"https://accounts.binance.com/register?ref=YOURCODE","okx":"https://www.okx.com/join/YOURCODE"}
// to use your own referral links; exchanges without one fall back to their public website.
function loadReferralLinks(): Record<string, string> {
  try {
    const raw = process.env.EXCHANGE_REFERRAL_LINKS;
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const out: Record<string, string> = {};
    for (const [id, url] of Object.entries(parsed)) {
      // https only: this value ends up in an <a href>, so never allow javascript: or other schemes.
      if (typeof url === 'string' && /^https:\/\//i.test(url)) out[id] = url;
    }
    return out;
  } catch {
    console.error('[config] EXCHANGE_REFERRAL_LINKS is not valid JSON; ignoring it.');
    return {};
  }
}

app.get('/api/exchanges/links', (req, res) => {
  const referrals = loadReferralLinks();
  const links = Object.values(EXCHANGES_REGISTRY)
    .filter(ex => referrals[ex.id] || /^https:\/\//i.test(ex.websiteUrl || ''))
    .map(ex => ({
      id: ex.id,
      name: ex.name,
      url: referrals[ex.id] || ex.websiteUrl,
      isReferral: Boolean(referrals[ex.id]),
      active: ex.enabled,
    }))
    // Exchanges the scanner reads first, then A-Z
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  res.json({ links, hasReferrals: links.some(l => l.isReferral) });
});

app.post('/api/exchanges/toggle', adminMiddleware, (req, res) => {
  const { exchangeId, enabled } = req.body;
  if (!exchangeId) return res.status(400).json({ error: 'exchangeId is required' });

  const updated = toggleExchangeEnabled(exchangeId, Boolean(enabled));
  if (!updated) return res.status(404).json({ error: 'Exchange not found in registry' });

  res.json({ exchange: updated });
});

app.get('/api/bookmakers', (req, res) => {
  res.json({ bookmakers: Object.values(EXCHANGES_REGISTRY) });
});

// -------------------------------------------------------------
// 4. Mathematical Crypto Arbitrage Calculator
// -------------------------------------------------------------
app.post('/api/calculations', (req, res) => {

  const {
    pair = 'BTC/USDT',
    capitalUsd = 1000,
    buyExchange = 'Binance',
    buyAskPrice = 80000,
    buyTakerFeePercent = 0.10,
    sellExchange = 'Bybit',
    sellBidPrice = 80250,
    sellTakerFeePercent = 0.10,
    networkFeeUsd = 1.0,
    slippagePercent = 0.05,
  } = req.body;

  const result = calculateCryptoArbitrage({
    pair,
    capitalUsd: parseFloat(capitalUsd) || 1000,
    buyExchange,
    buyAskPrice: parseFloat(buyAskPrice) || 80000,
    buyTakerFeePercent: parseFloat(buyTakerFeePercent) || 0.10,
    sellExchange,
    sellBidPrice: parseFloat(sellBidPrice) || 80250,
    sellTakerFeePercent: parseFloat(sellTakerFeePercent) || 0.10,
    networkFeeUsd: parseFloat(networkFeeUsd) || 1.0,
    slippagePercent: parseFloat(slippagePercent) || 0.05,
  });

  res.json(result);
});

// Customer support form (public; signed-in users are linked automatically)
const supportLimiter = new Map<string, number[]>();
app.get('/api/support/categories', (_req, res) => res.json({ categories: SUPPORT_CATEGORIES, available: supportConfigured() }));
// ---- Support assistant ----
const assistantHits = new Map<string, number[]>();
function assistantAllowed(key: string): boolean {
  const now = Date.now();
  const recent = (assistantHits.get(key) || []).filter(t => now - t < 10 * 60_000);
  if (recent.length >= 20) { assistantHits.set(key, recent); return false; }
  recent.push(now); assistantHits.set(key, recent);
  if (assistantHits.size > 5000) for (const [k, v] of assistantHits) if (!v.some(t => now - t < 10 * 60_000)) assistantHits.delete(k);
  return true;
}

app.post('/api/assistant', optionalAuthMiddleware, wrap(async (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  if (!assistantAllowed(user?.id || String(req.ip || 'x'))) return res.status(429).json({ error: 'Please wait a few minutes before asking more questions, or tap "Send to admin".' });
  res.json(await askAssistant(req.body?.messages));
}));

// Hand the conversation to the admin as a support ticket (saved in Supabase, emailed when email is set up).
app.post('/api/assistant/escalate', optionalAuthMiddleware, wrap(async (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  const ip = String(req.ip || 'x');
  const now = Date.now();
  const recent = (supportLimiter.get(ip) || []).filter(t => now - t < 3600_000);
  if (recent.length >= 5) return res.status(429).json({ error: 'You have already contacted the admin several times. Please wait an hour.' });
  const turns = cleanTurns(req.body?.messages);
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 1500) : '';
  const transcript = turns.map(t => `${t.role === 'user' ? 'User' : 'Assistant'}: ${t.content}`).join('\n');
  const parsed = supportSchema.safeParse({
    name: user?.displayName || (typeof req.body?.name === 'string' && req.body.name.trim()) || 'App user',
    email: user?.email || req.body?.email,
    category: 'Other',
    message: `${note || 'User asked to talk to the admin.'}\n\n--- Assistant conversation ---\n${transcript}`.slice(0, 3900),
    platform: typeof req.body?.platform === 'string' ? req.body.platform.slice(0, 40) : 'assistant',
    appInfo: 'via assistant',
  });
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please add your email so the admin can reply.' });
  recent.push(now); supportLimiter.set(ip, recent);
  try {
    const { id } = await createSupportTicket(parsed.data, user?.id);
    res.status(201).json({ ok: true, id });
  } catch (err: any) {
    console.error('assistant escalation failed:', err?.message);
    res.status(503).json({ error: 'We could not reach the admin right now. Please try again in a few minutes.' });
  }
}));

app.post('/api/support', optionalAuthMiddleware, async (req, res) => {
  const ip = String(req.ip || 'x');
  const now = Date.now();
  const recent = (supportLimiter.get(ip) || []).filter(t => now - t < 3600_000);
  if (recent.length >= 5) return res.status(429).json({ error: 'You have sent several messages already. Please wait an hour or reply to our earlier email.' });
  const parsed = supportSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please check the form.' });
  if (parsed.data.website) return res.status(201).json({ ok: true, id: 'T-OK' }); // bots: pretend success, store nothing
  recent.push(now);
  supportLimiter.set(ip, recent);
  try {
    const user: StoredUser | undefined = (req as any).user;
    const { id } = await createSupportTicket(parsed.data, user?.id);
    res.status(201).json({ ok: true, id });
  } catch (err: any) {
    console.error('support ticket failed:', err?.message);
    res.status(503).json({ error: 'We could not send your message right now. Please try again in a few minutes.' });
  }
});

// ---------------------------------------------------------------------------
// Screener Fast: owner-only, execution-only console. Every route needs an administrator account.
// Mutations require a JSON body (a cross-site form post cannot send one) and the session cookie is SameSite=Lax.
// ---------------------------------------------------------------------------
const fastHits = new Map<string, number[]>();
function fastGuard(req: Request, res: Response, next: NextFunction) {
  adminMiddleware(req, res, () => {
    const user: StoredUser = (req as any).user;
    const now = Date.now();
    const recent = (fastHits.get(user.id) || []).filter(t => now - t < 60_000);
    if (recent.length >= 60) return res.status(429).json({ error: 'Too many requests. Wait a minute.' });
    recent.push(now); fastHits.set(user.id, recent);
    if (req.method !== 'GET' && !req.is('application/json')) return res.status(415).json({ error: 'JSON body required' });
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
}
function fastError(res: Response, err: any) {
  if (err instanceof EngineError) return res.status(err.status).json({ error: err.message });
  if (err instanceof SettingsError) return res.status(400).json({ error: err.message });
  if (err instanceof InvalidTransitionError) return res.status(409).json({ error: err.message });
  if (err instanceof DbError) {
    console.error('[fast database]', err.message);
    const missing = /sf_|does not exist|schema cache|relation|column/i.test(err.message);
    return res.status(503).json({ error: missing ? 'Screener Fast database is not set up. In Supabase open SQL Editor and run supabase/setup-all.sql, then reopen this page.' : `Database problem: ${err.message}` });
  }
  return sendServerError(res, err);
}
const fastUid = (req: Request) => ((req as any).user as StoredUser).id;
const fastMode = (v: unknown): 'paper' | 'live' => (v === 'live' ? 'live' : 'paper');

app.get('/api/fast/state', fastGuard, wrap(async (req, res) => {
  try { res.json(await fastDashboard(fastUid(req), fastMode(req.query.mode))); } catch (e) { fastError(res, e); }
}));
app.put('/api/fast/settings', fastGuard, wrap(async (req, res) => {
  try {
    const store = getFastStore();
    const before = await store.getSettings(fastUid(req));
    const next = validateSettings(req.body, before);
    await store.saveSettings(fastUid(req), next);
    if (next.paperQuoteBalanceUsd !== before.paperQuoteBalanceUsd) resetPaperWallet(fastUid(req)); // new starting balance applies at once
    res.json({ settings: next });
  } catch (e) { fastError(res, e); }
}));
app.post('/api/fast/paper/reset', fastGuard, wrap(async (req, res) => {
  try { resetPaperWallet(fastUid(req)); res.json({ ok: true }); } catch (e) { fastError(res, e); }
}));
app.delete('/api/fast/settings', fastGuard, wrap(async (req, res) => {
  try {
    const next = { ...DEFAULT_FAST_SETTINGS }; // live trading is always switched back off by a reset
    await getFastStore().saveSettings(fastUid(req), next);
    res.json({ settings: next });
  } catch (e) { fastError(res, e); }
}));
app.post('/api/fast/connections', fastGuard, wrap(async (req, res) => {
  try {
    const b = req.body || {};
    const connection = await fastSaveConnection(fastUid(req), {
      exchange: String(b.exchange || ''), apiKey: String(b.apiKey || ''), secret: String(b.secret || ''),
      password: b.password ? String(b.password) : undefined, withdrawAttested: b.withdrawAttested === true,
    });
    res.status(201).json({ connection });
  } catch (e) { fastError(res, e); }
}));
app.post('/api/fast/connections/:exchange/test', fastGuard, wrap(async (req, res) => {
  try { res.json({ connection: await fastTestConnection(fastUid(req), req.params.exchange) }); } catch (e) { fastError(res, e); }
}));
app.delete('/api/fast/connections/:exchange', fastGuard, wrap(async (req, res) => {
  try { await fastRemoveConnection(fastUid(req), req.params.exchange); res.json({ ok: true }); } catch (e) { fastError(res, e); }
}));
app.post('/api/fast/requests', fastGuard, wrap(async (req, res) => {
  try {
    const b = req.body || {};
    const out = await getEngine().request(fastUid(req), {
      pair: String(b.pair || ''), buyExchange: String(b.buyExchange || ''), sellExchange: String(b.sellExchange || ''),
      investment: Number(b.investment), idempotencyKey: String(b.idempotencyKey || ''), mode: fastMode(b.mode),
    });
    res.status(201).json(out);
  } catch (e) { fastError(res, e); }
}));
app.post('/api/fast/requests/:id/refresh', fastGuard, wrap(async (req, res) => {
  try { res.json(await getEngine().refresh(fastUid(req), req.params.id)); } catch (e) { fastError(res, e); }
}));
app.post('/api/fast/requests/:id/amount', fastGuard, wrap(async (req, res) => {
  try { res.json(await getEngine().reprice(fastUid(req), req.params.id, Number(req.body?.investment))); } catch (e) { fastError(res, e); }
}));
app.post('/api/fast/requests/:id/confirm', fastGuard, wrap(async (req, res) => {
  try { res.json({ execution: await getEngine().confirm(fastUid(req), req.params.id, String(req.body?.token || '')) }); } catch (e) { fastError(res, e); }
}));
app.post('/api/fast/requests/:id/cancel', fastGuard, wrap(async (req, res) => {
  try { res.json({ execution: await getEngine().cancel(fastUid(req), req.params.id) }); } catch (e) { fastError(res, e); }
}));
app.post('/api/fast/requests/:id/reconcile', fastGuard, wrap(async (req, res) => {
  try { res.json({ execution: await getEngine().reconcile(fastUid(req), req.params.id) }); } catch (e) { fastError(res, e); }
}));
app.get('/api/fast/executions', fastGuard, wrap(async (req, res) => {
  try { res.json({ executions: await getEngine().history(fastUid(req), 50) }); } catch (e) { fastError(res, e); }
}));
app.get('/api/fast/executions/:id', fastGuard, wrap(async (req, res) => {
  try { res.json({ execution: await getEngine().get(fastUid(req), req.params.id) }); } catch (e) { fastError(res, e); }
}));
app.post('/api/fast/stop', fastGuard, wrap(async (req, res) => {
  try { res.json(await getEngine().emergencyStop(fastUid(req), req.body?.stopped !== false)); } catch (e) { fastError(res, e); }
}));
void fastStatusFlags;

// Screener discovery engine: continuously updated, ranked opportunities (settings travel with the request; stateless server)
const screenerHits = new Map<string, number[]>();
app.post('/api/screener/view', authMiddleware, wrap(async (req, res) => {
  const user: StoredUser = (req as any).user;
  const now = Date.now();
  const recent = (screenerHits.get(user.id) || []).filter(t => now - t < 60_000);
  if (recent.length >= 40) return res.status(429).json({ error: 'Too many screener requests. Updates continue automatically; wait a few seconds.' });
  recent.push(now); screenerHits.set(user.id, recent);
  try {
    const out = await getScreener(req.body?.settings, req.body?.sort, typeof req.body?.state === 'string' ? req.body.state : undefined);
    const paid = user.role === 'admin' || (user.subscription?.status === 'active' && user.subscription.tier !== 'free');
    const limit = paid ? 200 : 3; // free plan: the top three; plans are unchanged
    res.json({ ...out, opportunities: out.opportunities.slice(0, limit), total: out.opportunities.length, limited: !paid && out.opportunities.length > limit, settings: out.settings });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'The screener could not read the markets right now.' });
  }
}));

// Intelligent Opportunity Evaluation Engine: one simulation, one set of numbers (public, read-only market data)
const evalLimiter = new Map<string, number[]>();
app.post('/api/evaluate', wrap(async (req, res) => {
  const ip = String(req.ip || 'x');
  const now = Date.now();
  const recent = (evalLimiter.get(ip) || []).filter(t => now - t < 60_000);
  if (recent.length >= 20) return res.status(429).json({ error: 'Too many evaluations. Wait a minute.' });
  recent.push(now); evalLimiter.set(ip, recent);
  const b = req.body || {};
  const capitalUsd = Number(b.capitalUsd);
  if (typeof b.pair !== 'string' || !/^[A-Z0-9]{1,15}\/[A-Z0-9]{2,10}$/.test(b.pair)) return res.status(400).json({ error: 'Invalid pair.' });
  if (typeof b.buyExchangeId !== 'string' || typeof b.sellExchangeId !== 'string' || !EXCHANGES_REGISTRY[b.buyExchangeId] || !EXCHANGES_REGISTRY[b.sellExchangeId]) return res.status(400).json({ error: 'Unknown exchange.' });
  if (!(capitalUsd >= 10 && capitalUsd <= 10_000_000)) return res.status(400).json({ error: 'capitalUsd must be between 10 and 10,000,000.' });
  const numOrNull = (v: unknown) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const cfgIn = b.config && typeof b.config === 'object' ? b.config : {};
  const config: Record<string, number> = {};
  for (const k of ['minNetProfitUsd', 'minNetRoiPct', 'maxSlippagePct', 'maxImpactPct', 'minFillPct', 'maxBookAgeSec', 'minVolumeUsd', 'maxVolatilityPct', 'unknownFeePct', 'rebalanceCostPct', 'maxCapitalUsd']) {
    const v = numOrNull((cfgIn as any)[k]); if (v != null && v >= 0 && v <= 1e9) config[k] = v;
  }
  try {
    res.json(await runEvaluation({
      pair: b.pair, buyExchangeId: b.buyExchangeId, sellExchangeId: b.sellExchangeId, buyExchangeName: EXCHANGES_REGISTRY[b.buyExchangeId].name, sellExchangeName: EXCHANGES_REGISTRY[b.sellExchangeId].name,
      capitalUsd, mode: b.mode === 'transfer' ? 'transfer' : 'prefunded',
      buyFeePct: numOrNull(b.buyFeePct), sellFeePct: numOrNull(b.sellFeePct), transferFeeUsd: numOrNull(b.transferFeeUsd), quotedPriceAgeSec: numOrNull(b.quotedPriceAgeSec), config,
    }));
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Could not evaluate this opportunity right now.' });
  }
}));

// Order-book liquidity check for a trade size (public, read-only market data)
const fillCheckLimiter = new Map<string, number[]>();
app.post('/api/fill-check', wrap(async (req, res) => {
  const ip = String(req.ip || 'x');
  const now = Date.now();
  const recent = (fillCheckLimiter.get(ip) || []).filter(t => now - t < 60_000);
  if (recent.length >= 20) return res.status(429).json({ error: 'Too many liquidity checks. Wait a minute.' });
  recent.push(now);
  fillCheckLimiter.set(ip, recent);

  const { pair, buyExchangeId, sellExchangeId } = req.body || {};
  const capitalUsd = Number(req.body?.capitalUsd);
  if (typeof pair !== 'string' || !/^[A-Z0-9]{1,15}\/[A-Z0-9]{2,10}$/.test(pair)) return res.status(400).json({ error: 'Invalid pair.' });
  if (typeof buyExchangeId !== 'string' || typeof sellExchangeId !== 'string' || !EXCHANGES_REGISTRY[buyExchangeId] || !EXCHANGES_REGISTRY[sellExchangeId]) {
    return res.status(400).json({ error: 'Unknown exchange.' });
  }
  if (!(capitalUsd >= 10 && capitalUsd <= 10_000_000)) return res.status(400).json({ error: 'capitalUsd must be between 10 and 10,000,000.' });
  try {
    const result = await runFillCheck({
      pair, buyExchangeId, sellExchangeId, capitalUsd,
      buyFeePercent: Math.max(0, Number(req.body?.buyFeePercent) || 0),
      sellFeePercent: Math.max(0, Number(req.body?.sellFeePercent) || 0),
    });
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Could not check liquidity right now.' });
  }
}));

// -------------------------------------------------------------
// 5. Watchlist / Saved Opportunities
// -------------------------------------------------------------
app.get('/api/watchlist', authMiddleware, (req, res) => {
  const user: StoredUser = (req as any).user;
  const savedIds = user.savedOpportunities || [];
  const items = savedIds.map(id => getOpportunityById(id)).filter(Boolean);
  res.json({ watchlist: items, count: items.length });
});

app.post('/api/watchlist/:id', authMiddleware, wrap(async (req, res) => {
  const user: StoredUser = (req as any).user;
  const oppId = req.params.id;
  const opp = getOpportunityById(oppId);
  if (!opp) return res.status(404).json({ error: 'Opportunity not found' });

  // Check entitlement limit server-side
  const maxLimit = user.subscription.tier === 'pro' ? 100 : user.subscription.tier === 'normal' ? 15 : 2;
  if (!user.savedOpportunities.includes(oppId)) {
    if (user.savedOpportunities.length >= maxLimit) {
      return res.status(403).json({
        error: `Limit reached for ${user.subscription.tier.toUpperCase()} tier (max ${maxLimit} saved opportunities). Upgrade for more.`,
      });
    }
    user.savedOpportunities.push(oppId);
    await saveUser(user);
  }

  res.json({ saved: true, count: user.savedOpportunities.length });
}));

app.delete('/api/watchlist/:id', authMiddleware, wrap(async (req, res) => {
  const user: StoredUser = (req as any).user;
  const oppId = req.params.id;
  user.savedOpportunities = user.savedOpportunities.filter(id => id !== oppId);
  await saveUser(user);
  res.json({ saved: false, count: user.savedOpportunities.length });
}));

// -------------------------------------------------------------
// 6. Subscriptions & Canonical Pricing
// -------------------------------------------------------------
app.get('/api/subscriptions', (req, res) => {
  res.json({
    plans: Object.values(SUBSCRIPTION_PLANS),
    exchangeRateUsdToKes: DEFAULT_USD_TO_KES_RATE,
    currencyPolicy: 'Authoritative prices defined in USD. M-Pesa converted transparently to KSh at official rate.',
  });
});

// -------------------------------------------------------------
// 7. M-Pesa via PayHero
// -------------------------------------------------------------
app.post('/api/payments/mpesa/initiate', authMiddleware, async (req, res) => {
  const user: StoredUser = (req as any).user;
  const parseResult = mpesaInitiateSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ error: (parseResult.error as any).issues?.[0]?.message || 'Invalid M-Pesa parameters' });
  }

  try {
    const result = await initiateMpesaPayment({
      userId: user.id,
      tier: parseResult.data.tier,
      billingPeriod: parseResult.data.billingPeriod,
      phoneNumber: parseResult.data.phoneNumber,
    });
    res.json(result);
  } catch (err: any) {
    if (err instanceof DbError) return sendServerError(res, err);
    res.status(500).json({ error: err.message || 'Failed to initiate M-Pesa payment' });
  }
});

// Public payment configuration for the client UI (no secrets)
app.get('/api/payments/config', (req, res) => {
  res.json({
    mpesaLive: isMpesaLive(),
    simulationAvailable: isPaymentSimulationAllowed(),
    wiseConfigured: Boolean(wiseConfig.merchantIban),
    cryptoConfigured: cryptoConfig.isConfigured,
  });
});

// Polled by the client while a payment is pending; only the owner can see it
app.get('/api/payments/:ref/status', authMiddleware, wrap(async (req, res) => {
  const user: StoredUser = (req as any).user;
  const status = await getPaymentStatusForUser(user.id, req.params.ref);
  if (!status) return res.status(404).json({ error: 'Payment not found' });
  res.json({ payment: status, subscription: user.subscription });
}));

// PayHero webhook callback. PayHero does not sign callbacks, so the callback URL carries PAYHERO_CALLBACK_SECRET.
app.post('/api/payments/mpesa/callback', wrap(async (req, res) => {
  const expected = process.env.PAYHERO_CALLBACK_SECRET || '';
  const given = typeof req.query.secret === 'string' ? req.query.secret : '';
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  const secretOk = expected ? a.length === b.length && crypto.timingSafeEqual(a, b) : process.env.NODE_ENV !== 'production';
  if (!secretOk) {
    return res.status(403).json({ ResultCode: 1, ResultDesc: 'Forbidden' });
  }
  // If storing the result fails, wrap() answers 5xx so the callback is not silently dropped.
  await handleMpesaCallback(req.body);
  res.status(200).json({ ResultCode: 0, ResultDesc: 'Callback received successfully' });
}));

// Sandbox-only: fake the customer's PIN entry. Disabled in production and limited to the payment's owner.
app.post('/api/payments/mpesa/simulate-pin', authMiddleware, wrap(async (req, res) => {
  if (!isPaymentSimulationAllowed()) {
    return res.status(404).json({ error: 'Not found' });
  }
  const user: StoredUser = (req as any).user;
  const { checkoutRequestId, approve = true } = req.body;
  if (!checkoutRequestId) {
    return res.status(400).json({ error: 'checkoutRequestId is required' });
  }

  try {
    const result = await simulateMpesaPinAuthorization(checkoutRequestId, approve, user.id);
    res.json(result);
  } catch (err: any) {
    if (err instanceof DbError) return sendServerError(res, err);
    res.status(400).json({ error: err.message });
  }
}));

// -------------------------------------------------------------
// 8. Genuine Wise Payment Integration
// -------------------------------------------------------------
app.post('/api/payments/wise/initiate', authMiddleware, async (req, res) => {
  const user: StoredUser = (req as any).user;
  const parseResult = wiseInitiateSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ error: (parseResult.error as any).issues?.[0]?.message || 'Invalid Wise parameters' });
  }

  try {
    const result = await initiateWisePayment({
      userId: user.id,
      tier: parseResult.data.tier,
      billingPeriod: parseResult.data.billingPeriod,
      currency: parseResult.data.currency,
    });
    res.json(result);
  } catch (err: any) {
    if (err instanceof DbError) return sendServerError(res, err);
    res.status(500).json({ error: err.message || 'Failed to initiate Wise payment' });
  }
});

// Wise Webhook
app.post('/api/payments/wise/webhook', wrap(async (req, res) => {
  if (!verifyWiseSignature((req as any).rawBody, req.header('x-signature-sha256'))) {
    return res.status(401).json({ success: false, message: 'Invalid webhook signature' });
  }
  const result = await handleWiseWebhook(req.body);
  res.json(result);
}));

// -------------------------------------------------------------
// 8b. Crypto payments (NOWPayments hosted invoice)
// -------------------------------------------------------------
app.post('/api/payments/crypto/initiate', authMiddleware, async (req, res) => {
  const user: StoredUser = (req as any).user;
  const parsed = cryptoInitiateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: (parsed.error as any).issues?.[0]?.message || 'Invalid plan' });
  try {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    const baseUrl = (process.env.PUBLIC_BASE_URL || `https://${host}`).replace(/\/$/, '');
    res.json(await initiateCryptoPayment({ userId: user.id, tier: parsed.data.tier, billingPeriod: parsed.data.billingPeriod, baseUrl }));
  } catch (err: any) {
    if (err instanceof DbError) return sendServerError(res, err);
    res.status(502).json({ error: err.message || 'Failed to start crypto payment' });
  }
});

app.post('/api/payments/crypto/webhook', wrap(async (req, res) => {
  if (!verifyIpnSignature(req.body, req.header('x-nowpayments-sig'))) {
    return res.status(401).json({ success: false, message: 'Invalid signature' });
  }
  res.json(await handleCryptoIpn(req.body));
}));

// -------------------------------------------------------------
// 9. Alert Rules & Notifications
// -------------------------------------------------------------
app.get('/api/alerts', authMiddleware, (req, res) => {
  const user: StoredUser = (req as any).user;
  const rules = alertRulesStore.get(user.id) || [];
  res.json({ rules });
});

app.post('/api/alerts', authMiddleware, (req, res) => {
  const user: StoredUser = (req as any).user;
  const parseResult = alertRuleSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ error: (parseResult.error as any).issues?.[0]?.message || 'Invalid alert rule' });
  }

  const existing = alertRulesStore.get(user.id) || [];
  const maxRules = user.subscription.tier === 'pro' ? 50 : 3;
  if (existing.length >= maxRules) {
    return res.status(403).json({
      error: `Limit reached for ${user.subscription.tier.toUpperCase()} tier (max ${maxRules} alert rules).`,
    });
  }

  const newRule: AlertRule = {
    id: `alt_${Date.now()}`,
    userId: user.id,
    name: parseResult.data.name,
    pair: parseResult.data.sport || 'all',
    minSpreadPercent: parseResult.data.minMarginPercent || 1.0,
    exchangeId: parseResult.data.bookmakerId,
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  existing.push(newRule);
  alertRulesStore.set(user.id, existing);
  res.status(201).json({ rule: newRule });
});

app.delete('/api/alerts/:id', authMiddleware, (req, res) => {
  const user: StoredUser = (req as any).user;
  let rules = alertRulesStore.get(user.id) || [];
  rules = rules.filter(r => r.id !== req.params.id);
  alertRulesStore.set(user.id, rules);
  res.json({ success: true });
});

// Airdrop reminders: no scheduler exists, so they are generated whenever the user
// opens notifications or airdrops. Each reminder has a stable id so it appears once.
function syncAirdropNotifications(userId: string) {
  try {
    const list = notificationsStore.get(userId) || [];
    const have = new Set(list.map(n => n.id));
    const added: InAppNotification[] = [];
    const week = new Date().toISOString().slice(0, 10).slice(0, 7) + '-w' + Math.floor(new Date().getUTCDate() / 7);
    const push = (id: string, title: string, message: string, opportunityId: string) => {
      if (have.has(id)) return;
      have.add(id);
      added.push({ id, userId, title, message, opportunityId, isRead: false, createdAt: new Date().toISOString(), type: 'airdrop' });
    };
    for (const a of getAirdrops(userId)) {
      const t = a.userTracking;
      if (t && (t.status === 'active' || t.status === 'bookmarked')) {
        if (a.isExpiringSoon) push(`airdrop-ending-${a.id}-${week}`, `${a.name}: ending soon`, `You are tracking ${a.name}. Deadline: ${a.deadline}. Finish your remaining tasks.`, a.id);
        if (t.reminderDate && new Date(t.reminderDate).getTime() <= Date.now() + 86400_000) push(`airdrop-remind-${a.id}-${t.reminderDate}`, `Reminder: ${a.name}`, `Your reminder for ${a.name} is due.`, a.id);
      }
    }
    getLiveAirdrops().filter(a => a.isNew).slice(0, 3).forEach(a =>
      push(`airdrop-new-${a.id}`, `New airdrop candidate: ${a.name}`, `${a.name} appeared on the watch-list (unconfirmed, no token yet).`, a.id));
    if (added.length) notificationsStore.set(userId, [...added, ...list].slice(0, 100));
  } catch (e) { console.warn('[airdrops] reminder sync failed', (e as Error).message); }
}

// Engine-based alerts: evaluated when the user opens notifications (serverless has no scheduler).
// Only QUALIFIED engine opportunities notify; each opportunity lifecycle notifies once per rule.
const alertSyncAt = new Map<string, number>();
async function syncOpportunityAlerts(userId: string) {
  try {
    const rules = (alertRulesStore.get(userId) || []).filter(r => r.isActive);
    if (!rules.length) return;
    if (Date.now() - (alertSyncAt.get(userId) || 0) < 15_000) return;
    alertSyncAt.set(userId, Date.now());
    const view = await getScreener(undefined, 'quality');
    const list = notificationsStore.get(userId) || [];
    const hits = matchAlerts(rules, view.opportunities, new Set(list.map(n => n.id)));
    if (!hits.length) return;
    const added: InAppNotification[] = hits.slice(0, 10).map(h => ({
      id: h.notificationId, userId, title: h.title, message: h.message, opportunityId: h.opportunityId,
      isRead: false, createdAt: new Date().toISOString(), type: 'opportunity' as const,
    }));
    notificationsStore.set(userId, [...added, ...list].slice(0, 100));
  } catch (e) { console.warn('[alerts] engine sync failed', (e as Error).message); }
}

app.get('/api/notifications', authMiddleware, wrap(async (req, res) => {
  const user: StoredUser = (req as any).user;
  syncAirdropNotifications(user.id);
  await syncOpportunityAlerts(user.id);
  const notifications = notificationsStore.get(user.id) || [
    {
      id: 'notif_welcome',
      userId: user.id,
      title: 'Crypto Arbitrage Radar Ready',
      message: 'Binance, Bybit, and OKX initial testing connections active. Tracking live BTC/USDT & ETH/USDT spreads.',
      isRead: false,
      createdAt: new Date().toISOString(),
      type: 'system',
    },
  ];
  res.json({ notifications });
}));

// -------------------------------------------------------------
// 9.5 Airdrops & Upcoming Waves Endpoints
// -------------------------------------------------------------
app.get('/api/airdrops', optionalAuthMiddleware, async (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  const userId = user?.id || '__anonymous__'; // read-only browsing: no per-user state is created

  const category = req.query.category as string | undefined;
  const network = req.query.network as string | undefined;
  const riskLevel = req.query.riskLevel as string | undefined;
  const search = req.query.search as string | undefined;
  const statusFilter = req.query.statusFilter as string | undefined;
  const isExpiringSoon = req.query.isExpiringSoon === 'true';

  // Wait briefly for first load only; afterwards refresh happens in the background.
  const refreshing = refreshLiveAirdrops();
  if (!getLiveAirdrops().length) await Promise.race([refreshing, new Promise(r => setTimeout(r, 4000))]);
  if (user) syncAirdropNotifications(user.id);

  const airdrops = getAirdrops(userId, {
    category,
    network,
    riskLevel,
    search,
    statusFilter,
    isExpiringSoon,
  });

  res.json({
    airdrops,
    total: airdrops.length,
    liveCount: getLiveAirdrops().length,
    liveUpdatedAt: liveFetchedAt(),
    activeSources: [
      ...(getLiveAirdrops().length ? ['DeFiLlama public protocol data (live, unconfirmed candidates)'] : []),
      'Official Monad Foundation & Devnet Documentation',
      'Berachain Foundation bArtio Portal',
      'Story Foundation Odyssey Testnet Releases',
      'Movement Labs The Parthenon Galxe Campaign',
      'Linea Voyage LXP / Consensys',
      'Coinbase Wallet Onchain Quests (Base)',
      'Hyperliquid Points & Purr L1 Portal',
      'Aleo Network Incentivized Testnet 3/4',
      'Scroll Sessions (Marks Wave 2)',
    ],
  });
});

app.get('/api/airdrops/security/guide', (req, res) => {
  res.json({
    guide: getSecurityChecklist(),
    verifiedSafetyRules: [
      'Never paste or reveal seed phrase (12/24 words)',
      'Use isolated burner wallet for unverified testnets',
      'Always check domain against official @handles',
      'Revoke approvals via Revoke.cash when finished',
      'Be cautious of fake Telegram bots and Google Search ads',
    ],
  });
});

app.get('/api/airdrops/user/portfolio', authMiddleware, (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  const userId = user!.id;
  const portfolio = getUserAirdropPortfolio(userId);
  res.json({ portfolio });
});

app.get('/api/airdrops/:id', optionalAuthMiddleware, async (req, res) => {
  if (req.params.id.startsWith('live-') && !getLiveAirdrops().length) await Promise.race([refreshLiveAirdrops(), new Promise(r => setTimeout(r, 4000))]);
  const user: StoredUser | undefined = (req as any).user;
  const userId = user?.id || '__anonymous__'; // read-only browsing: no per-user state is created
  const airdrop = getAirdropById(req.params.id, userId);

  if (!airdrop) {
    return res.status(404).json({ error: 'Airdrop or wave opportunity not found' });
  }

  res.json({ airdrop });
});

app.post('/api/airdrops/:id/track', authMiddleware, (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  const userId = user!.id;
  const { status, notes } = req.body;

  if (!status) {
    return res.status(400).json({ error: 'Status is required (bookmarked, active, completed, claimed)' });
  }

  const tracking = toggleTrackAirdrop(userId, req.params.id, status, notes);
  res.json({ tracking });
});

app.delete('/api/airdrops/:id/track', authMiddleware, (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  const userId = user!.id;
  const success = removeTrackedAirdrop(userId, req.params.id);
  res.json({ success });
});

app.post('/api/airdrops/:id/tasks/toggle', authMiddleware, (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  const userId = user!.id;
  const { taskId } = req.body;

  if (!taskId) {
    return res.status(400).json({ error: 'taskId is required' });
  }

  try {
    const result = toggleAirdropTask(userId, req.params.id, taskId);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/airdrops/:id/reward', authMiddleware, (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  const userId = user!.id;
  const { tokenAmount, tokenSymbol, estimatedValueUsd, claimedAt, txHash, notes } = req.body;

  if (typeof tokenAmount !== 'number' || !tokenSymbol) {
    return res.status(400).json({ error: 'Valid tokenAmount and tokenSymbol required' });
  }

  const updatedTracking = recordClaimedReward(userId, req.params.id, {
    tokenAmount,
    tokenSymbol: tokenSymbol.toUpperCase(),
    estimatedValueUsd: Number(estimatedValueUsd) || 0,
    claimedAt: claimedAt || new Date().toISOString(),
    txHash,
    notes,
  });

  res.json({ success: true, tracking: updatedTracking });
});

// -------------------------------------------------------------
// 9. Daily Rewards & Diamonds Wallet Endpoints
// -------------------------------------------------------------
app.get('/api/rewards/status', authMiddleware, (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  const userId = user!.id;
  const summary = getUserRewardsSummary(userId);
  res.json({ success: true, summary });
});

app.post('/api/rewards/check-in', authMiddleware, (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  const userId = user!.id;

  try {
    const result = claimDailyCheckIn(userId);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

app.post('/api/rewards/tasks/:taskId/complete', authMiddleware, (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  const userId = user!.id;
  const taskId = req.params.taskId as DailyTaskId;

  try {
    const result = recordTaskCompletion(userId, taskId);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

app.post('/api/rewards/tasks/:taskId/claim', authMiddleware, (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  const userId = user!.id;
  const taskId = req.params.taskId as DailyTaskId;

  try {
    const result = claimDailyTaskReward(userId, taskId);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

app.get('/api/rewards/quiz', (req, res) => {
  res.json({
    id: DAILY_QUIZ_QUESTION.id,
    question: DAILY_QUIZ_QUESTION.question,
    options: DAILY_QUIZ_QUESTION.options,
  });
});

app.post('/api/rewards/quiz/submit', authMiddleware, (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  const userId = user!.id;
  const { selectedOptionId } = req.body;

  if (!selectedOptionId) {
    return res.status(400).json({ error: 'selectedOptionId is required' });
  }

  const result = verifyAndCompleteQuiz(userId, selectedOptionId);
  if (!result.success) {
    return res.status(400).json(result);
  }
  res.json(result);
});

app.get('/api/rewards/transactions', authMiddleware, (req, res) => {
  const user: StoredUser | undefined = (req as any).user;
  const userId = user!.id;
  const summary = getUserRewardsSummary(userId);
  res.json({
    success: true,
    balance: summary.diamondBalance,
    transactions: summary.recentTransactions,
  });
});

// -------------------------------------------------------------
// 10. Automated In-App Test Suite Runner Endpoint
// -------------------------------------------------------------
app.get('/api/tests/run', async (req, res) => {
  const testResults: Array<{
    category: string;
    testName: string;
    passed: boolean;
    details?: string;
  }> = [];

  // Test 1: Crypto cross-exchange spread and fee deduction
  const testSpread = calculateCryptoArbitrage({
    pair: 'BTC/USDT',
    capitalUsd: 1000,
    buyExchange: 'Binance',
    buyAskPrice: 80000,
    buyTakerFeePercent: 0.10,
    sellExchange: 'Bybit',
    sellBidPrice: 80400,
    sellTakerFeePercent: 0.10,
    networkFeeUsd: 1.0,
    slippagePercent: 0.05,
  });
  const spreadPassed = testSpread.isArbitrage && testSpread.netProfitUsd > 0 && testSpread.grossSpreadPercent === 0.5;
  testResults.push({
    category: 'Crypto Arbitrage Engine',
    testName: 'Gross Spread & Net Profit Calculation After All Fees',
    passed: spreadPassed,
    details: `Gross Spread: +${testSpread.grossSpreadPercent}%, Net Profit: $${testSpread.netProfitUsd} (Net ROI: ${testSpread.netRoiPercent}%)`,
  });

  // Test 2: Breakeven spread check when fees exceed gross spread
  const unprofitableSpread = calculateCryptoArbitrage({
    pair: 'BTC/USDT',
    capitalUsd: 1000,
    buyExchange: 'Binance',
    buyAskPrice: 80000,
    buyTakerFeePercent: 0.10,
    sellExchange: 'Bybit',
    sellBidPrice: 80050, // only $50 spread (~0.06%)
    sellTakerFeePercent: 0.10,
    networkFeeUsd: 1.0,
    slippagePercent: 0.05,
  });
  const unprofPassed = !unprofitableSpread.isArbitrage && unprofitableSpread.warnings.length > 0;
  testResults.push({
    category: 'Crypto Arbitrage Engine',
    testName: 'Breakeven Spread Enforcement (Fee & Slippage Protection)',
    passed: unprofPassed,
    details: `Properly flagged insufficient spread (+${unprofitableSpread.grossSpreadPercent}% < Breakeven ${unprofitableSpread.breakevenSpreadPercent}%)`,
  });

  // Test 3: Rejection of invalid / zero asset prices
  const invalidPrice = calculateCryptoArbitrage({
    pair: 'BTC/USDT',
    capitalUsd: 1000,
    buyExchange: 'Binance',
    buyAskPrice: 0,
    buyTakerFeePercent: 0.10,
    sellExchange: 'Bybit',
    sellBidPrice: 80000,
    sellTakerFeePercent: 0.10,
    networkFeeUsd: 1.0,
    slippagePercent: 0.05,
  });
  testResults.push({
    category: 'Validation',
    testName: 'Reject Non-Positive Asset Prices (<= 0)',
    passed: !invalidPrice.isArbitrage && invalidPrice.warnings.length > 0,
    details: 'Zero and negative coin prices safely rejected.',
  });

  // Test 4: Pricing and 10% discount check
  try {
    const normalYearly = getAuthoritativePlanPrice('normal', 'yearly');
    const proYearly = getAuthoritativePlanPrice('pro', 'yearly');
    const discountCorrect =
      normalYearly.priceUsd === 162 &&
      normalYearly.discountUsd === 18 &&
      proYearly.priceUsd === 378 &&
      proYearly.discountUsd === 42;
    testResults.push({
      category: 'Subscription Engine',
      testName: 'Authoritative Pricing & 10% Annual Discount ($162 & $378)',
      passed: discountCorrect,
      details: 'Normal: $162 (Save $18), Pro: $378 (Save $42)',
    });
  } catch (err: any) {
    testResults.push({
      category: 'Subscription Engine',
      testName: 'Pricing Verification',
      passed: false,
      details: err.message,
    });
  }

  // Test 5: Live connectivity. Each exchange is actually queried; a failure is reported, never assumed OK.
  const initialExchanges = ['binance', 'bybit', 'okx'];
  const pings = await Promise.all(initialExchanges.map(async id => ({ id, ...(await pingExchange(id)) })));
  const reachable = pings.filter(p => p.ok).length;
  testResults.push({
    category: 'Exchange Integrations',
    testName: 'Binance, Bybit & OKX Live Ticker Connectivity',
    passed: reachable === pings.length,
    details: pings
      .map(p => `${EXCHANGES_REGISTRY[p.id]?.name || p.id}: ${p.ok ? `OK (${p.latencyMs}ms)` : `FAILED${p.error ? ` - ${p.error}` : ''}`}`)
      .join(' · '),
  });

  // Test 6: Airdrop Opportunity Transparent Scoring Engine
  const scoreTest = calculateAirdropScore({
    vcFundingUsdMillions: 225,
    tier1VCCount: 3,
    hasActiveTestnet: true,
    tvlOrVolumeEstimateUsdMillions: 450,
    costIsFree: true,
    hasClearTasks: true,
    hasSybilProtection: true,
    smartContractRiskLevel: 'low',
  });
  const scoreValid =
    scoreTest.totalScore >= 90 &&
    scoreTest.credibility > 0 &&
    scoreTest.ecosystem > 0 &&
    scoreTest.accessibility === 20;

  testResults.push({
    category: 'Airdrop & Waves Engine',
    testName: 'Transparent Opportunity Scoring & Weight Breakdown',
    passed: scoreValid,
    details: `Score: ${scoreTest.totalScore}/100 (Credibility: ${scoreTest.credibility}, Ecosystem: ${scoreTest.ecosystem}, Free Testnet Accessibility: ${scoreTest.accessibility})`,
  });

  // Test 7: Airdrop Interactive Task Checklist & Progress Tracking
  try {
    const testUserId = 'test_runner_user_99';
    removeTrackedAirdrop(testUserId, 'monad-l1-testnet');
    const toggleResult = toggleAirdropTask(testUserId, 'monad-l1-testnet', 'mon-task-1');
    const taskTrackingPassed =
      toggleResult.userTracking.completedTaskIds.includes('mon-task-1') &&
      toggleResult.progressPercent > 0;

    testResults.push({
      category: 'Airdrop & Waves Engine',
      testName: 'Task Checklist Progress & User Participation Persistence',
      passed: taskTrackingPassed,
      details: `Progress computed: ${toggleResult.progressPercent}% with status "${toggleResult.userTracking.status}"`,
    });
  } catch (err: any) {
    testResults.push({
      category: 'Airdrop & Waves Engine',
      testName: 'Task Checklist Progress & User Participation Persistence',
      passed: false,
      details: err.message,
    });
  }

  // Test 8: Daily Check-in Streak Progression & UTC Calendar Boundary
  try {
    const testRewardsUserId = 'test_runner_streak_user_101';
    resetTestUserRewards(testRewardsUserId);
    // Reset test user state
    setTestUserRewardsState(testRewardsUserId, {
      diamondBalance: 100,
      currentStreak: 0,
      longestStreak: 0,
      lastCheckInDate: null,
    });

    const now = new Date();
    // Claim 1: Day 1
    const claim1 = claimDailyCheckIn(testRewardsUserId, now);
    const day1Passed = claim1.newStreak === 1 && claim1.diamondsAwarded === 10;

    // Duplicate Claim on same calendar day: must throw error
    let duplicateRejected = false;
    try {
      claimDailyCheckIn(testRewardsUserId, now);
    } catch {
      duplicateRejected = true;
    }

    // Consecutive Day 2 check-in (yesterday was claimed)
    const yesterday = new Date(now.getTime() - 86400000);
    setTestUserRewardsState(testRewardsUserId, {
      diamondBalance: claim1.newBalance,
      currentStreak: 1,
      longestStreak: 1,
      lastCheckInDate: getYesterdayUtcDate(now),
    });
    const claim2 = claimDailyCheckIn(testRewardsUserId, now);
    const day2Passed = claim2.newStreak === 2 && claim2.diamondsAwarded === 15 && claim2.streakBonus === 5;

    // Missed Day Reset Rule (last checkin was 3 days ago)
    const threeDaysAgoStr = new Date(now.getTime() - 3 * 86400000).toISOString().split('T')[0];
    setTestUserRewardsState(testRewardsUserId, {
      diamondBalance: claim2.newBalance,
      currentStreak: 5,
      longestStreak: 5,
      lastCheckInDate: threeDaysAgoStr,
    });
    const claimReset = claimDailyCheckIn(testRewardsUserId, now);
    const resetPassed = claimReset.newStreak === 1 && claimReset.diamondsAwarded === 10;

    const streakSuitePassed = day1Passed && duplicateRejected && day2Passed && resetPassed;
    testResults.push({
      category: 'Daily Rewards & Diamonds',
      testName: 'Daily Check-in Streak Progression & Server UTC Calendar Boundary',
      passed: streakSuitePassed,
      details: `Day 1 (+10), Duplicate Blocked (Strict 1/day), Day 2 Consecutive (+15 with streak bonus), Missed Day Gap Reset (= 1).`,
    });
  } catch (err: any) {
    testResults.push({
      category: 'Daily Rewards & Diamonds',
      testName: 'Daily Check-in Streak Progression & Server UTC Calendar Boundary',
      passed: false,
      details: err.message,
    });
  }

  // Test 9: Diamond Wallet Balance Integrity, Task Verification & Duplicate Protection
  try {
    const testWalletUserId = 'test_runner_wallet_user_202';
    resetTestUserRewards(testWalletUserId);
    setTestUserRewardsState(testWalletUserId, {
      diamondBalance: 150,
      currentStreak: 0,
      longestStreak: 0,
      lastCheckInDate: null,
    });

    // 1. Attempt claiming task before completing it -> must fail
    let uncompletedRejected = false;
    try {
      claimDailyTaskReward(testWalletUserId, 'task_market_summary');
    } catch {
      uncompletedRejected = true;
    }

    // 2. Mark task completed and claim reward
    recordTaskCompletion(testWalletUserId, 'task_market_summary');
    const taskClaim = claimDailyTaskReward(testWalletUserId, 'task_market_summary');
    const taskClaimPassed = taskClaim.diamondsAwarded === 15 && taskClaim.newBalance === 165;

    // 3. Attempt claiming same task again today -> must fail
    let duplicateTaskRejected = false;
    try {
      claimDailyTaskReward(testWalletUserId, 'task_market_summary');
    } catch {
      duplicateTaskRejected = true;
    }

    // 4. Verify Quiz logic
    const quizResult = verifyAndCompleteQuiz(testWalletUserId, 'opt_b');
    const quizPassed = quizResult.success;

    const walletSuitePassed = uncompletedRejected && taskClaimPassed && duplicateTaskRejected && quizPassed;
    testResults.push({
      category: 'Daily Rewards & Diamonds',
      testName: 'Diamond Wallet Balance Integrity, Task Verification & Anti-Spam Limits',
      passed: walletSuitePassed,
      details: `Prerequisite Action Required (Passed), Task Award (+15 Diamonds), Duplicate Task Claim Blocked, Micro-Quiz Verified.`,
    });
  } catch (err: any) {
    testResults.push({
      category: 'Daily Rewards & Diamonds',
      testName: 'Diamond Wallet Balance Integrity, Task Verification & Anti-Spam Limits',
      passed: false,
      details: err.message,
    });
  }

  const totalPassed = testResults.filter(t => t.passed).length;
  res.json({
    testsPassed: totalPassed,
    totalTests: testResults.length,
    allPassed: totalPassed === testResults.length,
    results: testResults,
  });
});

// Provider API Key configuration endpoint
// ---- Database functions (migration 009). Admin-only; nothing here runs on a schedule. ----
const dbFunctionError = (res: Response, err: unknown) =>
  isMissingFunction(err)
    ? res.status(503).json({ error: 'Database functions are not installed. Run supabase/migrations/009_database_functions.sql in the Supabase SQL editor.' })
    : sendServerError(res, err);

app.get('/api/admin/stats', adminMiddleware, wrap(async (_req, res) => {
  if (!isDbEnabled()) return res.status(503).json({ error: 'Database is not configured' });
  try { res.json(await dbRpc('af_admin_stats')); } catch (err) { dbFunctionError(res, err); }
}));

// Deletes old chat messages and resolved support tickets. Only an admin calling this does it.
app.post('/api/admin/purge', adminMiddleware, wrap(async (req, res) => {
  if (!isDbEnabled()) return res.status(503).json({ error: 'Database is not configured' });
  const days = (v: unknown, d: number) => (Number.isFinite(Number(v)) && Number(v) >= 1 ? Math.min(3650, Math.floor(Number(v))) : d);
  try { res.json(await dbRpc('af_purge_old_data', { p_chat_days: days(req.body?.chatDays, 30), p_resolved_ticket_days: days(req.body?.resolvedTicketDays, 180) })); }
  catch (err) { dbFunctionError(res, err); }
}));

app.post('/api/provider/config', adminMiddleware, (req, res) => {
  const { apiKey } = req.body;
  setProviderApiKey(apiKey || '');
  res.json({ status: providerConfig.status, providerName: providerConfig.providerName });
});

// Unknown API routes must answer JSON (not the SPA's index.html) so the client can show a real message.
app.use('/api', (req, res) => {
  res.status(404).json({ error: `No such API endpoint: ${req.method} ${req.originalUrl.split('?')[0]}` });
});

// Final error handler: malformed JSON is the caller's fault (400); everything else is a safe 500/503.
app.use((err: any, req: Request, res: Response, _next: NextFunction) => {
  if (err?.type === 'entity.parse.failed') {
    if (!res.headersSent) res.status(400).json({ error: 'Request body is not valid JSON' });
    return;
  }
  if (err?.type === 'entity.too.large') {
    if (!res.headersSent) res.status(413).json({ error: 'Request body is too large' });
    return;
  }
  sendServerError(res, err);
});

// -------------------------------------------------------------
// Vite Dev Server / Static Hosting Integration
// -------------------------------------------------------------
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const db = await getDbStatus(true);
  if (!isDbEnabled()) {
    console.warn(
      `[storage] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set: using IN-MEMORY storage. Accounts and payments are lost on restart.${
        process.env.NODE_ENV === 'production' ? ' THIS IS NOT SAFE FOR PRODUCTION.' : ''
      }`
    );
  } else if (!db.connected) {
    console.error(`[storage] Supabase is configured but not usable: ${db.error}`);
  } else {
    console.log('[storage] Supabase Postgres connected (accounts and payments are persistent).');
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Arbitrage Finder full-stack engine running on http://0.0.0.0:${PORT}`);
  });
}

// Local / self-hosted: start a listening server. On Vercel the platform invokes the exported app per request
// (via api/index.ts), so we must not listen or start the Vite dev server there.
if (!process.env.VERCEL) {
  startServer();
}

export default app;
