// Makes worker.js, the one file that Cloudflare runs: node backend/cloudflare/build.mjs
import fs from 'node:fs'; import crypto from 'node:crypto';
const read = (f) => { const t = fs.readFileSync(new URL(f, import.meta.url), 'utf8'); return t.slice(t.indexOf('function ')).trim(); };
export const parts = { M: read('worker.src.js'), X: read('extra.src.js') }, { M, X } = parts;
export const out = "import { DurableObject } from 'cloudflare:workers';\n" + X + '\n' + M + '\nconst made = M(X, DurableObject);\nexport const Hub = made.Hub;\nexport default made.worker;\n';
fs.writeFileSync(new URL('worker.js', import.meta.url), out);
for (const [n, t] of [...Object.entries(parts), ['all', out]]) console.log(n, t.length, crypto.createHash('sha256').update(t).digest('hex').slice(0, 16));
