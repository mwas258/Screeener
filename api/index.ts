/**
 * Vercel entry point. The Express app is loaded lazily so that if it cannot start (missing module, bad import,
 * crash while booting) the browser receives a readable JSON error instead of Vercel's opaque
 * "500 FUNCTION_INVOCATION_FAILED" page. Open /api/health to see it.
 */
let appPromise: Promise<(req: unknown, res: unknown) => void> | undefined;

export default async function handler(req: any, res: any) {
  try {
    appPromise ??= import('../server.js').then(m => m.default as any);
    const app = await appPromise;
    return app(req, res);
  } catch (err: any) {
    appPromise = undefined; // allow a retry on the next request
    console.error('[boot] server failed to start:', err);
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json');
    res.end(
      JSON.stringify({
        error: 'The API failed to start on this deployment.',
        detail: String(err?.message || err).slice(0, 600),
      })
    );
  }
}
