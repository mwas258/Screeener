/**
 * Social Sign-In (Google & Apple) ID-token verification.
 *
 * Dependency-free: uses Node's built-in `crypto` to verify RS256 signatures
 * against each provider's published JWKS, then validates issuer, audience and
 * expiry. Nothing is trusted from the client except the signed ID token.
 *
 * Environment:
 *   GOOGLE_CLIENT_ID     OAuth 2.0 Web client ID (Google Cloud Console)
 *   APPLE_CLIENT_ID      Apple "Services ID" (Sign in with Apple, web)
 *   APPLE_REDIRECT_URI   HTTPS redirect URI registered for that Services ID
 */

import crypto from 'crypto';

export type SocialProvider = 'google' | 'apple';

export interface SocialProfile {
  provider: SocialProvider;
  providerUserId: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
}

interface Jwk {
  kid: string;
  kty: string;
  alg?: string;
  n?: string;
  e?: string;
  [k: string]: unknown;
}

export type JwksFetcher = (url: string) => Promise<{ keys: Jwk[] }>;

const PROVIDERS = {
  google: {
    jwksUrl: 'https://www.googleapis.com/oauth2/v3/certs',
    issuers: ['https://accounts.google.com', 'accounts.google.com'],
  },
  apple: {
    jwksUrl: 'https://appleid.apple.com/auth/keys',
    issuers: ['https://appleid.apple.com'],
  },
} as const;

const JWKS_TTL_MS = 60 * 60 * 1000;
const CLOCK_SKEW_SEC = 60;
const jwksCache = new Map<string, { keys: Jwk[]; fetchedAt: number }>();

export function getSocialConfig() {
  const googleClientId = process.env.GOOGLE_CLIENT_ID || '';
  const appleClientId = process.env.APPLE_CLIENT_ID || '';
  const appleRedirectUri = process.env.APPLE_REDIRECT_URI || '';
  return {
    google: { enabled: Boolean(googleClientId), clientId: googleClientId },
    apple: {
      enabled: Boolean(appleClientId && appleRedirectUri),
      clientId: appleClientId,
      redirectUri: appleRedirectUri,
    },
  };
}

const defaultFetchJwks: JwksFetcher = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`JWKS fetch failed (${res.status})`);
  return (await res.json()) as { keys: Jwk[] };
};

async function getKey(url: string, kid: string, fetchJwks: JwksFetcher): Promise<Jwk | undefined> {
  const cached = jwksCache.get(url);
  const fresh = cached && Date.now() - cached.fetchedAt < JWKS_TTL_MS;
  if (fresh) {
    const hit = cached!.keys.find((k) => k.kid === kid);
    if (hit) return hit;
    // Unknown kid: providers rotate keys, so allow one refresh (rate-limited to 1/min).
    if (Date.now() - cached!.fetchedAt < 60_000) return undefined;
  }
  const { keys } = await fetchJwks(url);
  jwksCache.set(url, { keys, fetchedAt: Date.now() });
  return keys.find((k) => k.kid === kid);
}

function decodeSegment<T>(segment: string): T {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as T;
}

/**
 * Verifies a Google or Apple ID token and returns the trusted profile.
 * Throws an Error with a user-safe message on any failure.
 */
export async function verifySocialIdToken(
  provider: SocialProvider,
  idToken: string,
  opts: { fetchJwks?: JwksFetcher; now?: number } = {}
): Promise<SocialProfile> {
  const config = getSocialConfig()[provider];
  if (!config.enabled) {
    throw new Error(`${provider === 'google' ? 'Google' : 'Apple'} sign-in is not configured on this server`);
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('Malformed identity token');

  let header: { alg?: string; kid?: string };
  let claims: Record<string, any>;
  try {
    header = decodeSegment(parts[0]);
    claims = decodeSegment(parts[1]);
  } catch {
    throw new Error('Malformed identity token');
  }

  // Pin the algorithm: never accept "none" or HMAC variants.
  if (header.alg !== 'RS256' || !header.kid) throw new Error('Unsupported identity token');

  const spec = PROVIDERS[provider];
  let jwk: Jwk | undefined;
  try {
    jwk = await getKey(spec.jwksUrl, header.kid, opts.fetchJwks ?? defaultFetchJwks);
  } catch {
    throw new Error('Could not reach the identity provider. Please try again.');
  }
  if (!jwk) throw new Error('Unknown signing key');

  let valid = false;
  try {
    const publicKey = crypto.createPublicKey({ key: jwk as crypto.JsonWebKey, format: 'jwk' });
    valid = crypto.verify(
      'RSA-SHA256',
      Buffer.from(`${parts[0]}.${parts[1]}`),
      publicKey,
      Buffer.from(parts[2], 'base64url')
    );
  } catch {
    valid = false;
  }
  if (!valid) throw new Error('Invalid identity token signature');

  const nowSec = Math.floor((opts.now ?? Date.now()) / 1000);
  if (!(spec.issuers as readonly string[]).includes(claims.iss)) throw new Error('Untrusted token issuer');

  const aud: string[] = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(config.clientId)) throw new Error('Token was not issued for this application');

  if (typeof claims.exp !== 'number' || claims.exp + CLOCK_SKEW_SEC < nowSec) throw new Error('Identity token expired');
  if (typeof claims.iat === 'number' && claims.iat - CLOCK_SKEW_SEC > nowSec) throw new Error('Identity token not yet valid');

  if (typeof claims.sub !== 'string' || !claims.sub) throw new Error('Identity token has no subject');
  if (typeof claims.email !== 'string' || !claims.email) {
    throw new Error('Your account did not share an email address. Please allow email access and retry.');
  }

  // Apple encodes booleans as the strings "true"/"false".
  const emailVerified = claims.email_verified === true || claims.email_verified === 'true';
  if (!emailVerified) throw new Error('Your email address is not verified with the provider');

  return {
    provider,
    providerUserId: claims.sub,
    email: claims.email.toLowerCase(),
    emailVerified,
    name: typeof claims.name === 'string' ? claims.name : undefined,
    picture: typeof claims.picture === 'string' ? claims.picture : undefined,
  };
}

/** Test helper: drop cached provider keys. */
export function clearJwksCache() {
  jwksCache.clear();
}
