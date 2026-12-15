// Reads .env and writes js/env.js, which the site loads in the browser.
// Run by `npm run dev` and `npm run build`; with Live Server, run `npm run env` after editing .env.
import fs from 'node:fs';

const KEYS = ['FIREBASE_API_KEY', 'FIREBASE_PROJECT_ID', 'FIREBASE_COLLECTION'];
const env = {};
if (fs.existsSync('.env')) {
  for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} else {
  console.log(
    'No .env file: the site will show the local projects list (copy .env.example to .env).',
  );
}
const out = Object.fromEntries(KEYS.map((k) => [k, env[k] || '']));
fs.writeFileSync(
  'js/env.js',
  '// Generated from .env by tools/env.mjs. Do not edit, do not commit.\n' +
    `export const ENV = ${JSON.stringify(out, null, 2)};\n`,
);
console.log(`js/env.js written (Firebase project: ${out.FIREBASE_PROJECT_ID || 'none'})`);
