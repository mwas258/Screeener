/**
 * Arbitrage Finder - Authentication Page
 * Sign in / Sign up with email + password, Google and Apple.
 * Design System: Dark Gold Glassmorphism
 *
 * Validation mirrors packages/shared/src/validation.ts (registerSchema / loginSchema);
 * the server re-validates everything and is the source of truth.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ForgotPanel } from './PasswordReset';
import {
  TrendingUp,
  Mail,
  Lock,
  User as UserIcon,
  Eye,
  EyeOff,
  ShieldCheck,
  Globe,
  Zap,
  Gift,
  AlertCircle,
  Check,
  Loader2,
} from 'lucide-react';
import { registerSchema, loginSchema } from '../../packages/shared/src/validation';

export interface AuthenticatedPayload {
  token: string;
  user: any;
  isNew?: boolean;
}

interface Props {
  onAuthenticated: (payload: AuthenticatedPayload) => void;
}

interface ProviderConfig {
  google: { enabled: boolean; clientId: string };
  apple: { enabled: boolean; clientId: string; redirectUri: string };
}

type Mode = 'signin' | 'signup';

declare global {
  interface Window {
    google?: any;
    AppleID?: any;
  }
}

const GOOGLE_SRC = 'https://accounts.google.com/gsi/client';
const APPLE_SRC = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js';

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === 'true') return resolve();
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Failed to load ' + src)));
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.defer = true;
    s.onload = () => {
      s.dataset.loaded = 'true';
      resolve();
    };
    s.onerror = () => reject(new Error('Failed to load ' + src));
    document.head.appendChild(s);
  });
}

function firstIssue(err: any, fallback: string): string {
  return err?.issues?.[0]?.message || fallback;
}

const AppleLogo = () => (
  <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="currentColor" aria-hidden="true">
    <path d="M16.37 1.43c0 1.14-.46 2.22-1.2 3.01-.8.86-2.1 1.52-3.16 1.43-.13-1.1.41-2.25 1.15-3 .83-.87 2.2-1.5 3.21-1.44zM20.5 17.3c-.55 1.27-.81 1.83-1.52 2.95-.99 1.56-2.39 3.5-4.12 3.51-1.54.02-1.94-1-4.03-.99-2.09.01-2.53 1.01-4.07.99-1.73-.02-3.05-1.77-4.04-3.33C-.28 15.9-.57 10.76 1.15 8.1c1.22-1.9 3.15-3.01 4.97-3.01 1.85 0 3.01 1.01 4.54 1.01 1.48 0 2.38-1.01 4.52-1.01 1.62 0 3.34.88 4.56 2.4-4 2.19-3.35 7.9.76 9.81z" />
  </svg>
);

const GoogleLogo = () => (
  <svg viewBox="0 0 48 48" className="w-[18px] h-[18px]" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

export default function AuthPage({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<Mode>('signin');
  const [forgot, setForgot] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);

  const [busy, setBusy] = useState<'form' | 'google' | 'apple' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [providers, setProviders] = useState<ProviderConfig | null>(null);

  const googleBtnRef = useRef<HTMLDivElement>(null);
  const googleReady = useRef(false);

  // ---------- Provider configuration ----------
  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/providers')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (!cancelled) setProviders(cfg);
      })
      .catch(() => {
        if (!cancelled) setProviders(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // ---------- Shared completion handler ----------
  const complete = async (res: Response) => {
    const data = await res.json().catch(() => null);
    if (!data) {
      // HTML or empty body: the API is down, still starting, or the request never reached it
      throw new Error(
        res.status === 404
          ? 'The sign-in service was not found on this site (HTTP 404). The backend API is not deployed or is not reachable at /api. Please contact the site administrator.'
          : res.status >= 500
          ? `The server did not respond properly (HTTP ${res.status}). It may be restarting or misconfigured. Please try again shortly.`
          : 'Unexpected response from the server. Please try again.'
      );
    }
    if (!res.ok) throw new Error(`${data.error || `Request failed (HTTP ${res.status})`}${data.detail ? ` (${data.detail})` : ''}`);
    if (!data.token || !data.user) throw new Error('The server returned an incomplete response. Please try again.');
    onAuthenticated({ token: data.token, user: data.user, isNew: data.isNew });
  };

  const friendly = (err: any, fallback: string) =>
    err instanceof TypeError ? 'Cannot reach the server. Check your connection and try again.' : err?.message || fallback;

  const socialSignIn = async (provider: 'google' | 'apple', idToken: string, name?: string) => {
    setBusy(provider);
    setError(null);
    try {
      const res = await fetch(`/api/auth/${provider}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, displayName: name }),
      });
      await complete(res);
    } catch (err: any) {
      setError(friendly(err, 'Social sign-in failed'));
      setBusy(null);
    }
  };

  // ---------- Google Identity Services ----------
  const socialRef = useRef(socialSignIn);
  socialRef.current = socialSignIn;

  useEffect(() => {
    if (!providers?.google?.enabled) return;
    let cancelled = false;
    loadScript(GOOGLE_SRC)
      .then(() => {
        if (cancelled || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: providers.google.clientId,
          callback: (resp: { credential?: string }) => {
            if (resp.credential) socialRef.current('google', resp.credential);
          },
          ux_mode: 'popup',
          use_fedcm_for_prompt: true,
        });
        googleReady.current = true;
        renderGoogleButton();
      })
      .catch(() => setError('Could not load Google sign-in. Check your connection and try again.'));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providers]);

  const renderGoogleButton = () => {
    const el = googleBtnRef.current;
    if (!el || !googleReady.current || !window.google?.accounts?.id) return;
    el.innerHTML = '';
    window.google.accounts.id.renderButton(el, {
      type: 'standard',
      theme: 'filled_black',
      size: 'large',
      shape: 'pill',
      logo_alignment: 'center',
      text: mode === 'signup' ? 'signup_with' : 'signin_with',
      width: Math.min(400, Math.max(200, el.offsetWidth || 320)),
    });
  };

  // Re-render so the label follows the active tab ("Sign in with" / "Sign up with")
  useEffect(renderGoogleButton, [mode, providers]);

  // ---------- Apple ----------
  const handleApple = async () => {
    if (!providers?.apple?.enabled) return;
    setError(null);
    setBusy('apple');
    try {
      await loadScript(APPLE_SRC);
      window.AppleID.auth.init({
        clientId: providers.apple.clientId,
        scope: 'name email',
        redirectURI: providers.apple.redirectUri,
        state: crypto.randomUUID(),
        usePopup: true,
      });
      const result = await window.AppleID.auth.signIn();
      const idToken: string | undefined = result?.authorization?.id_token;
      if (!idToken) throw new Error('Apple did not return an identity token');
      const n = result?.user?.name;
      const fullName = n ? [n.firstName, n.lastName].filter(Boolean).join(' ') : undefined;
      await socialSignIn('apple', idToken, fullName);
    } catch (err: any) {
      // Apple rejects with { error: 'popup_closed_by_user' } when dismissed: not an error worth showing.
      if (err?.error && /popup_closed|user_cancelled/.test(err.error)) {
        setBusy(null);
        return;
      }
      setError(err?.message || 'Apple sign-in failed');
      setBusy(null);
    }
  };

  // ---------- Password rules (same as registerSchema) ----------
  const rules = useMemo(
    () => [
      { label: 'At least 8 characters', ok: password.length >= 8 },
      { label: 'One uppercase letter', ok: /[A-Z]/.test(password) },
      { label: 'One number', ok: /[0-9]/.test(password) },
    ],
    [password]
  );
  const strength = rules.filter((r) => r.ok).length;
  const strengthColor = ['var(--color-border)', 'var(--color-negative)', 'var(--color-warning)', 'var(--color-positive)'][strength];

  // ---------- Email form ----------
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);

    if (mode === 'signup') {
      const parsed = registerSchema.safeParse({ email, password, displayName: displayName.trim() });
      if (!parsed.success) return setError(firstIssue(parsed.error, 'Please check your details'));
      if (password !== confirm) return setError('Passwords do not match');
      if (!acceptTerms) return setError('Please accept the Terms and Risk Disclosure to continue');
    } else {
      const parsed = loginSchema.safeParse({ email, password });
      if (!parsed.success) return setError(firstIssue(parsed.error, 'Please check your details'));
    }

    setBusy('form');
    try {
      const res = await fetch(mode === 'signup' ? '/api/auth/register' : '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === 'signup'
            ? { email: email.trim(), password, displayName: displayName.trim() }
            : { email: email.trim(), password }
        ),
      });
      await complete(res);
    } catch (err: any) {
      setError(friendly(err, 'Something went wrong'));
      setBusy(null);
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setConfirm('');
  };

  const inputCls =
    'w-full bg-[color:var(--color-main-bg)] border border-[color:var(--color-border)] focus:border-[color:var(--color-gold)] focus:ring-1 focus:ring-[color:var(--color-gold)]/40 outline-none rounded-xl pl-10 pr-3 py-2.5 text-sm text-[color:var(--color-primary-text)] placeholder:text-[color:var(--color-disabled-text)] transition-colors';

  const googleUnavailable = providers !== null && !providers.google?.enabled;
  const appleUnavailable = providers !== null && !providers.apple?.enabled;

  return (
    <div className="min-h-screen bg-[color:var(--color-main-bg)] text-[color:var(--color-primary-text)] font-sans flex selection:bg-[color:var(--color-gold)]/20 selection:text-[color:var(--color-gold-text)]">
      {/* ---------- Brand panel (desktop) ---------- */}
      <aside className="hidden lg:flex flex-col justify-between w-[46%] relative overflow-hidden p-12 bg-gradient-to-br from-[color:var(--color-card-surface)] via-[color:var(--color-secondary-bg)] to-[color:var(--color-main-bg)] border-r border-[color:var(--color-border)]">
        <div className="absolute -top-32 -left-32 w-[28rem] h-[28rem] rounded-full bg-[color:var(--color-gold)]/10 blur-3xl" aria-hidden />
        <div className="relative flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/35 flex items-center justify-center text-[color:var(--color-gold-text)]">
            <TrendingUp className="w-5 h-5" />
          </div>
          <span className="font-extrabold tracking-tight text-lg">Arbitrage Finder</span>
        </div>

        <div className="relative space-y-8 max-w-md">
          <div className="space-y-3">
            <h1 className="text-4xl font-extrabold tracking-tight leading-tight">
              See the spread <span className="text-[color:var(--color-gold-text)]">before</span> it closes.
            </h1>
            <p className="text-[color:var(--color-secondary-text)] leading-relaxed">
              Real-time cross-exchange crypto arbitrage with every fee, withdrawal cost and slippage already deducted, so the
              number you see is the number you'd keep.
            </p>
          </div>

          <ul className="space-y-4 text-sm">
            {[
              { icon: Zap, title: 'Live on Binance, Bybit & OKX', body: 'Spot order-book prices, with 50+ exchanges in the registry.' },
              { icon: ShieldCheck, title: 'Non-custodial & read-only', body: 'We never touch your funds or ask for trading keys.' },
              { icon: Globe, title: 'Pay with M-Pesa or Wise', body: 'Yearly plans include a 10% discount ($162 Normal, $378 Pro).' },
              { icon: Gift, title: 'Airdrops & daily rewards', body: 'Verified airdrop tracker plus a daily check-in streak.' },
            ].map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-3">
                <div className="mt-0.5 w-8 h-8 shrink-0 rounded-lg bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/25 flex items-center justify-center text-[color:var(--color-gold-text)]">
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-semibold text-[color:var(--color-primary-text)]">{title}</p>
                  <p className="text-[color:var(--color-secondary-text)] text-[13px]">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[11px] text-[color:var(--color-disabled-text)] max-w-md leading-relaxed">
          Arbitrage involves transfer delays, fees and price movement. Displayed opportunities are estimates, not guaranteed
          profit. Not financial advice.
        </p>
      </aside>

      {/* ---------- Form panel ---------- */}
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-[420px] space-y-6">
          <div className="lg:hidden flex items-center justify-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/35 flex items-center justify-center text-[color:var(--color-gold-text)]">
              <TrendingUp className="w-[18px] h-[18px]" />
            </div>
            <span className="font-extrabold tracking-tight">Arbitrage Finder</span>
          </div>

          <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-6 sm:p-7 shadow-2xl shadow-[color:var(--color-shadow-soft)] space-y-5">
            {/* Tabs */}
            <div role="tablist" aria-label="Authentication mode" className="grid grid-cols-2 p-1 bg-[color:var(--color-main-bg)] border border-[color:var(--color-border)] rounded-xl">
              {(['signin', 'signup'] as Mode[]).map((m) => (
                <button
                  key={m}
                  role="tab"
                  aria-selected={mode === m}
                  type="button"
                  onClick={() => switchMode(m)}
                  className={`py-2 text-sm font-semibold rounded-lg transition-all ${
                    mode === m ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] shadow-md shadow-[color:var(--color-gold)]/20' : 'text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]'
                  }`}
                >
                  {m === 'signin' ? 'Sign in' : 'Create account'}
                </button>
              ))}
            </div>

            <div>
              <h2 className="text-xl font-bold tracking-tight">{mode === 'signin' ? 'Welcome back' : 'Start scanning in a minute'}</h2>
              <p className="text-[13px] text-[color:var(--color-secondary-text)] mt-1">
                {mode === 'signin'
                  ? 'Sign in to your scanner, calculator and saved opportunities.'
                  : 'Free tier included. Upgrade to Normal or Pro any time.'}
              </p>
            </div>

            {/* Social */}
            <div className="space-y-2.5">
              {providers?.google?.enabled ? (
                <div className="relative">
                  <div ref={googleBtnRef} className="flex justify-center min-h-[44px]" />
                  {busy === 'google' && (
                    <div className="absolute inset-0 bg-[color:var(--color-card-surface)]/80 rounded-full flex items-center justify-center">
                      <Loader2 className="w-4 h-4 animate-spin text-[color:var(--color-gold-text)]" />
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled
                  title={googleUnavailable ? 'Google sign-in is not configured on this server (GOOGLE_CLIENT_ID)' : undefined}
                  className="w-full h-11 rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-elevated-surface)] text-[color:var(--color-disabled-text)] text-sm font-medium flex items-center justify-center gap-2.5 cursor-not-allowed"
                >
                  <GoogleLogo /> {mode === 'signup' ? 'Sign up' : 'Sign in'} with Google
                </button>
              )}

              <button
                type="button"
                onClick={handleApple}
                disabled={!providers?.apple?.enabled || busy !== null}
                title={appleUnavailable ? 'Apple sign-in is not configured on this server (APPLE_CLIENT_ID / APPLE_REDIRECT_URI)' : undefined}
                className={`w-full h-11 rounded-full text-sm font-medium flex items-center justify-center gap-2.5 transition-colors ${
                  providers?.apple?.enabled
                    ? 'bg-white text-black hover:bg-[color:var(--color-primary-text)] disabled:opacity-60'
                    : 'border border-[color:var(--color-border)] bg-[color:var(--color-elevated-surface)] text-[color:var(--color-disabled-text)] cursor-not-allowed'
                }`}
              >
                {busy === 'apple' ? <Loader2 className="w-4 h-4 animate-spin" /> : <AppleLogo />}
                {mode === 'signup' ? 'Sign up' : 'Sign in'} with Apple
              </button>

              {(googleUnavailable || appleUnavailable) && (
                <p className="text-[11px] text-[color:var(--color-disabled-text)] text-center">
                  {googleUnavailable && appleUnavailable
                    ? 'Google and Apple sign-in are not set up on this server yet.'
                    : googleUnavailable
                    ? 'Google sign-in is not set up on this server yet.'
                    : 'Apple sign-in is not set up on this server yet.'}
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-[color:var(--color-disabled-text)]">
              <span className="flex-1 h-px bg-[color:var(--color-border)]" />
              or with email
              <span className="flex-1 h-px bg-[color:var(--color-border)]" />
            </div>

            {/* Email form */}
            <form onSubmit={submit} noValidate className="space-y-3.5">
              {mode === 'signup' && (
                <div>
                  <label htmlFor="displayName" className="block text-xs font-medium text-[color:var(--color-secondary-text)] mb-1.5">
                    Display name
                  </label>
                  <div className="relative">
                    <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[color:var(--color-disabled-text)]" />
                    <input
                      id="displayName"
                      type="text"
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Alex Kimani"
                      maxLength={50}
                      className={inputCls}
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="email" className="block text-xs font-medium text-[color:var(--color-secondary-text)] mb-1.5">
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[color:var(--color-disabled-text)]" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-medium text-[color:var(--color-secondary-text)] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[color:var(--color-disabled-text)]" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signup' ? 'Create a strong password' : 'Your password'}
                    className={`${inputCls} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--color-disabled-text)] hover:text-[color:var(--color-primary-text)]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {mode === 'signin' && (
                  <button type="button" onClick={() => setForgot(true)} className="mt-2 text-xs text-[color:var(--color-gold)] min-h-[44px] underline-offset-2 hover:underline">
                    Forgot password?
                  </button>
                )}

                {mode === 'signup' && (
                  <div className="mt-2.5 space-y-2">
                    <div className="flex gap-1" aria-hidden>
                      {[0, 1, 2].map((i) => (
                        <span key={i} className="h-1 flex-1 rounded-full transition-colors" style={{ background: i < strength ? strengthColor : '#3F3F42' }} />
                      ))}
                    </div>
                    <ul className="grid grid-cols-1 gap-1">
                      {rules.map((r) => (
                        <li key={r.label} className={`flex items-center gap-1.5 text-[11px] ${r.ok ? 'text-[color:var(--color-positive-text)]' : 'text-[color:var(--color-disabled-text)]'}`}>
                          <Check className={`w-3 h-3 ${r.ok ? '' : 'opacity-30'}`} /> {r.label}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {mode === 'signup' && (
                <>
                  <div>
                    <label htmlFor="confirm" className="block text-xs font-medium text-[color:var(--color-secondary-text)] mb-1.5">
                      Confirm password
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[color:var(--color-disabled-text)]" />
                      <input
                        id="confirm"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                        placeholder="Repeat your password"
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 text-[12px] text-[color:var(--color-secondary-text)] leading-snug cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptTerms}
                      onChange={(e) => setAcceptTerms(e.target.checked)}
                      className="mt-0.5 accent-[color:var(--color-gold)]"
                    />
                    <span>
                      I understand arbitrage carries risk and displayed profits are estimates, and I agree to the Terms of Service and
                      Privacy Policy.
                    </span>
                  </label>
                </>
              )}

              <div aria-live="polite">
                {error && (
                  <div role="alert" className="flex items-start gap-2 bg-[color:var(--color-negative)]/10 border border-[color:var(--color-negative)]/30 text-[color:var(--color-negative-text)] text-[13px] rounded-xl px-3 py-2.5">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={busy !== null}
                className="w-full h-11 bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] active:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] font-bold text-sm rounded-xl transition-all shadow-md shadow-[color:var(--color-gold)]/20 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {busy === 'form' && <Loader2 className="w-4 h-4 animate-spin" />}
                {mode === 'signin' ? 'Sign in' : 'Create account'}
              </button>
            </form>
            {forgot && mode === 'signin' && <ForgotPanel initialEmail={email} onClose={() => setForgot(false)} />}

            <p className="text-center text-[13px] text-[color:var(--color-secondary-text)]">
              {mode === 'signin' ? "Don't have an account? " : 'Already have an account? '}
              <button type="button" onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')} className="text-[color:var(--color-gold-text)] font-semibold hover:underline">
                {mode === 'signin' ? 'Create one' : 'Sign in'}
              </button>
            </p>
          </div>

          <p className="text-center text-[11px] text-[color:var(--color-disabled-text)] leading-relaxed px-4">
            Protected by salted password hashing and signed sessions. We never ask for exchange API keys with withdrawal permission.
          </p>
        </div>
      </main>
    </div>
  );
}
