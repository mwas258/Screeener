// Cloudflare (Workers/Pages) rejects any static file over 25 MiB, and the Android APK (~59 MiB) lives in public/downloads.
// The website links to the APK on the main (Vercel) domain, so on Cloudflare builds we simply leave it out of dist.
import fs from 'node:fs';
import path from 'node:path';
const onCloudflare = process.env.CF_PAGES === '1' || process.env.WORKERS_CI === '1' || process.env.SKIP_APK === '1';
const dir = path.resolve('dist/downloads');
if (onCloudflare && fs.existsSync(dir)) {
  for (const f of fs.readdirSync(dir)) {
    if (f.endsWith('.apk')) { fs.rmSync(path.join(dir, f)); console.log(`[postbuild] removed ${f} from dist (Cloudflare 25 MiB file limit)`); }
  }
}
