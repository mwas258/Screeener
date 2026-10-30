/**
 * Vercel function entry (bundled into api/index.js by `npm run build:api`).
 *
 * Why a bundle: Vercel compiles each TypeScript file on its own and then loads the result as native ES modules.
 * That broke the API at start-up ("does not provide an export named ...") because the monorepo-style relative
 * imports ('../../../../packages/shared/src/x.js' -> x.ts) are not resolved the way the code expects.
 * esbuild resolves the whole import graph once, so what runs on Vercel is exactly what was tested.
 *
 * The Express app is loaded lazily: if it cannot start, the browser gets a readable JSON error
 * (visible on the sign-in page and at /api/health) instead of Vercel's opaque 500 page.
 */
let appPromise: Promise<(req: unknown, res: unknown) => void> | undefined;

export default async function handler(req: any, res: any) {
  try {
    appPromise ??= import('../../../server.js').then(m => m.default as any);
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
