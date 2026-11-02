// Usage: npm run check:env   (reads .env if present, or whatever the host provides). Prints names only, never values.
import fs from 'node:fs';
import dotenv from 'dotenv';
dotenv.config();
const spec = JSON.parse(fs.readFileSync(new URL('./env-spec.json', import.meta.url), 'utf8'));
let missingRequired = 0;
const line = (ok, name, note) => console.log(`${ok ? '✅' : '❌'} ${name.padEnd(28)} ${ok ? '' : note}`);
for (const [group, label] of [['required', 'REQUIRED'], ['recommended', 'RECOMMENDED'], ['optional', 'OPTIONAL']]) {
  console.log(`\n${label}`);
  for (const [name, note] of Object.entries(spec[group])) {
    const ok = Boolean((process.env[name] || '').trim());
    if (!ok && group === 'required') missingRequired++;
    line(ok, name, group === 'optional' ? `(off) ${note}` : note);
  }
}
console.log(missingRequired ? `\n${missingRequired} required setting(s) missing. Add them in your host's Environment Variables screen.` : '\nAll required settings are present.');
process.exit(missingRequired ? 1 : 0);
