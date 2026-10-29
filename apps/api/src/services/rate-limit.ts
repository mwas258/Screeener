/**
 * Small in-memory rate limiter for credential endpoints.
 *
 * - Counts FAILED attempts only: a successful login/sign-up does not eat the budget,
 *   so normal users are never locked out by their own (or a neighbour's) successes.
 * - The key must be the real client IP. Behind a reverse proxy this requires
 *   `app.set('trust proxy', ...)`, otherwise every visitor shares the proxy's address.
 */

type Req = { ip?: string; socket?: { remoteAddress?: string } };
type Res = {
  statusCode: number;
  setHeader(name: string, value: string): unknown;
  status(code: number): { json(body: unknown): unknown };
  on(event: 'finish', cb: () => void): unknown;
};

export function createFailureRateLimiter(opts: { maxFailures: number; windowMs: number; now?: () => number }) {
  const { maxFailures, windowMs } = opts;
  const now = opts.now ?? Date.now;
  const failures = new Map<string, { count: number; resetAt: number }>();

  // Drop expired entries now and then so the map cannot grow without bound.
  const sweep = () => {
    const t = now();
    for (const [k, v] of failures) if (v.resetAt <= t) failures.delete(k);
  };

  return function limiter(req: Req, res: Res, next: () => void) {
    if (failures.size > 5000) sweep();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const t = now();
    const entry = failures.get(key);

    if (entry && entry.resetAt > t && entry.count >= maxFailures) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - t) / 1000)));
      return res.status(429).json({ error: 'Too many failed attempts. Please wait a few minutes and try again.' });
    }

    res.on('finish', () => {
      // 4xx on a credential endpoint = bad password / invalid input / unknown token. 2xx and 3xx are free.
      if (res.statusCode < 400 || res.statusCode === 429) return;
      const current = failures.get(key);
      const ts = now();
      if (!current || current.resetAt <= ts) failures.set(key, { count: 1, resetAt: ts + windowMs });
      else current.count += 1;
    });
    next();
  };
}
