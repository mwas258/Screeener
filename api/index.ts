/**
 * Vercel serverless entry point.
 *
 * The frontend (Vite, `dist/`) is served as static files by Vercel's CDN. Every `/api/*` request is
 * rewritten to this function (see vercel.json), which runs the same Express app used locally by `npm run dev`.
 * Note the explicit `.js` extension: Vercel runs ESM TypeScript, which requires it on relative imports.
 */
import app from '../server.js';

export default app;
